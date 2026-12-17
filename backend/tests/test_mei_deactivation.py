from datetime import date, timedelta

import pytest

from app.core.database import get_db
from app.models.mei_contract import MeiContract
from app.models.monthly_closing import MonthlyClosing
from test_api_flow import client  # noqa: F401
from test_launch_adjustments import launch_setup  # noqa: F401


@pytest.fixture
def active_contract(client, launch_setup):  # noqa: F811
    headers, person, contract_id, batch = launch_setup
    session = next(client.app.dependency_overrides[get_db]())
    contract = session.get(MeiContract, contract_id)
    contract.end_date = date.today() + timedelta(days=180)
    session.commit()
    return headers, person, contract_id, batch


def decision(contract_id, action="terminate"):
    return {"status": "INACTIVE", "mei_contract_action": action, "mei_contract_ids": [contract_id],
            "mei_terminated_on": date.today().isoformat(), "mei_attachment_name": "distrato.pdf",
            "mei_attachment_data_url": "data:application/pdf;base64,AA=="}


def test_deactivation_warns_and_requires_explicit_decision(client, active_contract):  # noqa: F811
    headers, person, contract_id, _ = active_contract
    path = f"/api/employees/{person}"
    check = client.get(path + "/deactivation-check", headers=headers)
    assert check.status_code == 200
    assert [item["id"] for item in check.json()["contracts"]] == [contract_id]
    assert client.patch(path, headers=headers, json={"status": "INACTIVE"}).status_code == 409
    assert client.patch(path, headers=headers, json={**decision(contract_id), "mei_contract_ids": []}).status_code == 409
    session = next(client.app.dependency_overrides[get_db]())
    assert session.get(MeiContract, contract_id).status == "Ativo"


def test_can_keep_contract_and_reactivate_without_reactivating_terminated_contract(client, active_contract):  # noqa: F811
    headers, person, contract_id, _ = active_contract
    path = f"/api/employees/{person}"
    result = client.patch(path, headers=headers, json=decision(contract_id, "keep"))
    assert result.status_code == 200, result.text
    assert result.json()["status"] == "INACTIVE"
    session = next(client.app.dependency_overrides[get_db]())
    assert session.get(MeiContract, contract_id).status == "Ativo"
    assert client.patch(path, headers=headers, json={"status": "ACTIVE"}).status_code == 200
    assert client.patch(path, headers=headers, json=decision(contract_id)).status_code == 200
    assert client.patch(path, headers=headers, json={"status": "ACTIVE"}).status_code == 200
    session.expire_all()
    assert session.get(MeiContract, contract_id).status == "Distratado"


def test_termination_preserves_history_costs_and_audit(client, active_contract):  # noqa: F811
    headers, person, contract_id, batch = active_contract
    launch = f"/api/demo/launches/{batch['id']}"
    assert client.patch(launch, headers=headers, json={"items": [{"employment_id": person, "amount": 1000}]}).status_code == 200
    assert client.post(launch + "/confirm", headers=headers).status_code == 200
    payroll = client.get("/api/demo/payroll?competency=2025-03", headers=headers).json()
    response = client.patch(f"/api/employees/{person}", headers=headers, json=decision(contract_id))
    assert response.status_code == 200, response.text
    assert response.json()["status"] == "INACTIVE"
    assert client.get("/api/demo/payroll?competency=2025-03", headers=headers).json() == payroll
    assert client.get(launch, headers=headers).json()["total"] == 1000
    contracts = client.get("/api/demo/mei-contracts", headers=headers).json()
    contract = next(item for item in contracts if item["id"] == contract_id)
    assert contract["status"] == "Distratado"
    assert contract["terminated_on"] == date.today().isoformat()
    assert contract["attachment_name"] == "qa.pdf"  # Original signed document remains.
    assert contract["termination_attachment_name"] == "distrato.pdf"
    logs = client.get("/api/demo/audit-logs?module=Contratos%20MEI", headers=headers).json()
    assert any(item["action"] == "Distrato por inativação" for item in logs)
    future = (date.today().replace(day=1) + timedelta(days=32)).strftime("%Y-%m")
    launch = client.post("/api/demo/launches", headers=headers, json={"kind": "MEI", "competency": future})
    assert launch.status_code == 200
    assert launch.json()["eligible_count"] == 0


@pytest.mark.parametrize("change,status", [
    ({"mei_attachment_name": None, "mei_attachment_data_url": None}, 422),
    ({"mei_terminated_on": "2024-01-01"}, 422),
    ({"mei_terminated_on": (date.today() + timedelta(days=1)).isoformat()}, 422),
])
def test_invalid_termination_does_not_partially_deactivate(client, active_contract, change, status):  # noqa: F811
    headers, person, contract_id, _ = active_contract
    result = client.patch(f"/api/employees/{person}", headers=headers, json={**decision(contract_id), **change})
    assert result.status_code == status
    directory = client.get("/api/employees", headers=headers).json()
    assert next(item for item in directory if item["id"] == person)["status"] == "ACTIVE"
    session = next(client.app.dependency_overrides[get_db]())
    assert session.get(MeiContract, contract_id).status == "Ativo"


def test_closed_competency_blocks_both_changes(client, active_contract):  # noqa: F811
    headers, person, contract_id, _ = active_contract
    session = next(client.app.dependency_overrides[get_db]())
    session.add(MonthlyClosing(company_id=1, competency=date.today().strftime("%Y-%m"), status="CLOSED"))
    session.commit()
    assert client.patch(f"/api/employees/{person}", headers=headers, json=decision(contract_id)).status_code == 409
    assert session.get(MeiContract, contract_id).status == "Ativo"


def test_expired_contract_does_not_require_confirmation_and_scope_is_respected(client, launch_setup):  # noqa: F811
    headers, person, _, _ = launch_setup
    path = f"/api/employees/{person}"
    assert client.get(path + "/deactivation-check?company_id=999", headers=headers).status_code == 404
    assert client.get(path + "/deactivation-check", headers=headers).json()["contracts"] == []
    assert client.patch(path, headers=headers, json={"status": "INACTIVE"}).status_code == 200
