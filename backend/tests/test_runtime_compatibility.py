import json
from pathlib import Path
import shutil
import subprocess

import pytest

from app.main import app
from test_api_flow import client  # noqa: F401


ROOT = Path(__file__).resolve().parents[2]
POWERSHELL = shutil.which("pwsh") or shutil.which("powershell")


def test_health_declares_running_version_and_editing_capability(client):  # noqa: F811
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "version": app.version,
                               "capabilities": {"confirmed_launch_editing": True}}


@pytest.mark.skipif(not POWERSHELL, reason="Requires PowerShell; never executes the updater itself")
@pytest.mark.parametrize("filename", ["server-update.ps1", "server-status.ps1"])
def test_operational_scripts_parse_without_executing(filename):
    path = str(ROOT / "scripts" / filename).replace("'", "''")
    result = subprocess.run([POWERSHELL, "-NoProfile", "-NonInteractive", "-Command", f"""
        $parseTokens = $null; $parseErrors = $null
        [System.Management.Automation.Language.Parser]::ParseFile('{path}', [ref]$parseTokens, [ref]$parseErrors) | Out-Null
        if ($parseErrors.Count) {{ throw ($parseErrors | Out-String) }}
        "PARSE_OK"
    """], capture_output=True, text=True, timeout=20)
    assert result.returncode == 0, result.stderr
    assert "PARSE_OK" in result.stdout


@pytest.mark.skipif(not POWERSHELL, reason="Requires PowerShell; tests isolated function with mocked HTTP")
@pytest.mark.parametrize("version,capability,status,setup_failure,expected", [
    ("current", True, "ok", False, True),
    ("0.0.1", True, "ok", False, False),
    (None, True, "ok", False, False),
    ("current", False, "ok", False, False),
    ("current", None, "ok", False, False),
    ("current", True, "error", False, False),
    ("current", True, "ok", True, False),
])
def test_updater_rejects_old_or_incompatible_api(version, capability, status, setup_failure, expected):
    path = str(ROOT / "scripts" / "server-update.ps1").replace("'", "''")
    health = json.dumps({"status": status, "version": app.version if version == "current" else version,
                         "capabilities": {"confirmed_launch_editing": capability}})
    # Extract ONLY the readiness function. No installation, tasks, ports or database operations.
    command = f"""
        $parseTokens = $null; $parseErrors = $null
        $ast = [System.Management.Automation.Language.Parser]::ParseFile('{path}', [ref]$parseTokens, [ref]$parseErrors)
        $node = $ast.Find({{param($n) $n -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $n.Name -eq 'Test-ApiReady'}}, $true)
        if (-not $node) {{ throw 'Readiness function missing' }}
        Invoke-Expression $node.Extent.Text
        $ExpectedApiVersion = '{app.version}'
        $testHealth = '{health}' | ConvertFrom-Json
        function Invoke-RestMethod([string]$Uri, [int]$TimeoutSec) {{
            if ($Uri.EndsWith('/health')) {{ return $testHealth }}
            if (${str(setup_failure).lower()}) {{ throw 'Setup unavailable' }}
            return @{{ initialized = $true }}
        }}
        Test-ApiReady
    """
    result = subprocess.run([POWERSHELL, "-NoProfile", "-NonInteractive", "-Command", command],
                            capture_output=True, text=True, timeout=20)
    assert result.returncode == 0, result.stderr
    assert result.stdout.strip().lower() == str(expected).lower(), result.stdout + result.stderr
