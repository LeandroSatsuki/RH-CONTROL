import pytest

from test_api_flow import client  # noqa: F401
from test_launch_adjustments import launch_setup  # noqa: F401


@pytest.mark.parametrize("code,name,field,payroll", [
    ("VT", "Vale transporte", "transport_daily", "transport"),
    ("AL", "Alimentação", "meal_daily", "meal"),
])
def test_rates(client, launch_setup, code, name, field, payroll):  # noqa: F811
    headers, person, *_ = launch_setup
    client.get("/api/demo/benefits/catalog", headers=headers)
    path = "/api/demo/benefit-distributions"
    edit = client.patch(f"/api/employees/{person}", headers=headers, json={"benefits": [name], field: 10.25})
    assert edit.status_code == 200, edit.text
    data = {"competency": "2025-03", "employee_ids": [person], "benefit_code": code, "description": "Teste",
            "items": [{"employee_id": person, "days_worked": 20, "daily_extra": 1.25, "total_extra": 5}]}
    created = client.post(path, headers=headers, json=data)
    assert created.status_code == 201, created.text
    row = created.json()["items"][0]
    assert row["amount"] == 235
    patch_path = f"{path}/{row['id']}"
    assert client.patch(patch_path, headers=headers, json={"daily_extra": -1}).status_code == 422
    assert client.patch(patch_path, headers=headers, json={"value_per_day": 12}).json()["amount"] == 270
    saved = client.get(path + "?competency=2025-03", headers=headers).json()[0]
    assert saved["daily_extra"] == 1.25 and saved["total_extra"] == 5
    assert client.get("/api/demo/payroll?competency=2025-03", headers=headers).json()[0][payroll] == 270
    assert client.patch(patch_path, headers=headers, json={"days_worked": 0}).json()["amount"] == 5


def test_bulk(client, launch_setup):  # noqa: F811
    headers, person, *_ = launch_setup
    path = "/api/employees"
    first = client.get(path, headers=headers).json()[0]
    second = client.post(path, headers=headers, json={
        "cpf": "11144477735", "full_name": "Outra pessoa", "employee_code": "QA-02",
        "company_id": 1, "employment_type_id": first["employment_type"]["id"],
        "result_center_id": first["result_center"]["id"], "job_title": "Gerente",
        "admission_date": "2025-01-01", "salary_base": 100, "pix_key_type": "CPF", "pix_key": "11144477735",
    })
    assert second.status_code == 201, second.text
    bulk = path + "/bulk-edit?company_id=1"
    data = {"ids": [person, second.json()["id"]], "benefits": {"Vale transporte": True}, "transport_daily": 8}
    for key in ("cpf", "street", "salary_base", "employee_code", "status"):
        assert client.post(bulk, headers=headers, json={**data, key: "invalid"}).status_code == 422
    assert client.post(bulk, headers=headers, json={**data, "ids": [person, 999]}).status_code == 409
    assert client.get(path, headers=headers).json()[0]["transport_daily"] is None
    assert client.post(bulk, headers=headers, json=data).json() == {"updated": 2}
    rows = client.get(path, headers=headers).json()
    assert all(float(row["transport_daily"]) == 8 for row in rows)
    assert sum("Cesta básica" in row["benefits"] for row in rows) == 1
    assert len({row["job_title"] for row in rows}) == 2


def test_upgrade_keeps_existing_amounts():
    from importlib.util import module_from_spec, spec_from_file_location
    from pathlib import Path
    import sqlalchemy as sa
    from alembic.migration import MigrationContext
    from alembic.operations import Operations

    path = Path(__file__).parents[1] / "alembic/versions/20261218_0026_daily_benefits.py"
    spec = spec_from_file_location("daily", path)
    migration = module_from_spec(spec)
    spec.loader.exec_module(migration)
    with sa.create_engine("sqlite://").begin() as conn:
        conn.exec_driver_sql("CREATE TABLE employments (id INTEGER PRIMARY KEY)")
        conn.exec_driver_sql("CREATE TABLE benefit_distributions (amount NUMERIC)")
        conn.exec_driver_sql("INSERT INTO employments VALUES (1)")
        conn.exec_driver_sql("INSERT INTO benefit_distributions VALUES (123.45)")
        migration.op = Operations(MigrationContext.configure(conn))
        migration.upgrade()
        assert conn.exec_driver_sql("SELECT * FROM employments").one() == (1, None, None)
        assert conn.exec_driver_sql("SELECT * FROM benefit_distributions").one() == (123.45, 0, 0)
