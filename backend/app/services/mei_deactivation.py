from datetime import date

from sqlalchemy import select

from app.models.mei_contract import MeiContract


def current_mei_contracts(db, employment_id: int, company_id: int, *, lock=False):
    today = date.today()
    query = select(MeiContract).where(
        MeiContract.employee_id == employment_id,
        MeiContract.company_id == company_id,
        MeiContract.status == "Ativo",
        MeiContract.signed_at.is_not(None),
        MeiContract.cancelled_at.is_(None),
        MeiContract.terminated_on.is_(None),
        MeiContract.start_date <= today,
        MeiContract.end_date >= today,
    ).order_by(MeiContract.id)
    return list(db.scalars(query.with_for_update() if lock else query))
