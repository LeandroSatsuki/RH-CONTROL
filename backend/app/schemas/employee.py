import re
from datetime import date
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.models.enums import EmploymentStatus, PixKeyType
from app.schemas.catalog import EmploymentTypeRead, ResultCenterRead


def normalize_cpf(value: str) -> str:
    return re.sub(r"\D", "", value)


def is_valid_cpf(value: str) -> bool:
    cpf = normalize_cpf(value)
    if len(cpf) != 11 or cpf == cpf[0] * 11:
        return False
    for size in (9, 10):
        total = sum(int(cpf[index]) * (size + 1 - index) for index in range(size))
        digit = (total * 10) % 11
        if digit == 10:
            digit = 0
        if digit != int(cpf[size]):
            return False
    return True


def is_valid_cnpj(value: str) -> bool:
    cnpj = normalize_cpf(value)
    if len(cnpj) != 14 or cnpj == cnpj[0] * 14:
        return False
    for size, weights in (
        (12, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]),
        (13, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]),
    ):
        total = sum(int(cnpj[index]) * weights[index] for index in range(size))
        digit = 0 if total % 11 < 2 else 11 - total % 11
        if digit != int(cnpj[size]):
            return False
    return True


def is_valid_cpf_cnpj(value: str) -> bool:
    normalized = normalize_cpf(value)
    if len(normalized) == 11:
        return is_valid_cpf(normalized)
    if len(normalized) == 14:
        return is_valid_cnpj(normalized)
    return False


class DailyRates(BaseModel):
    transport_daily: Decimal | None = Field(None, ge=0, max_digits=14, decimal_places=2)
    meal_daily: Decimal | None = Field(None, ge=0, max_digits=14, decimal_places=2)


class EmployeeBulkEdit(DailyRates):
    model_config = ConfigDict(extra="forbid")
    ids: list[int] = Field(min_length=2, max_length=1000)
    job_title: str = Field(default="", max_length=120)
    supervisor_name: str = Field(default="", max_length=120)
    benefits: dict[str, bool] = Field(default_factory=dict)


class EmployeeCreate(DailyRates):
    family_allowance_eligible: bool = False
    company_id: int = 1
    cpf: str
    full_name: str = Field(min_length=3, max_length=180)
    employee_code: str = Field(min_length=1, max_length=40)
    employment_type_id: int
    result_center_id: int
    job_title: str = Field(min_length=2, max_length=120)
    department: str = Field(default="", max_length=120)
    admission_date: date
    termination_date: date | None = None
    status: EmploymentStatus = EmploymentStatus.ACTIVE
    daily_hours: Decimal = Field(default=Decimal("8.80"), gt=0, le=24)
    salary_base: Decimal = Field(gt=0)
    gratification: Decimal = Field(default=Decimal("0.00"), ge=0)
    cost_aid: Decimal = Field(default=Decimal("0.00"), ge=0)
    notes: str = ""
    email: str = Field(default="", max_length=180)
    phone: str = Field(default="", max_length=20)
    supervisor_name: str = ""
    cep: str = ""
    street: str = ""
    address_number: str = ""
    address_complement: str = ""
    neighborhood: str = ""
    city: str = ""
    state: str = ""
    bank_code: str = ""
    bank_name: str = Field(default="", max_length=120)
    bank_agency: str = Field(default="", max_length=20)
    bank_account: str = Field(default="", max_length=30)
    bank_account_digit: str = Field(default="", max_length=5)
    pix_key_type: PixKeyType
    pix_key: str = Field(min_length=3, max_length=120)
    benefits: list[str] = Field(default_factory=list)

    @field_validator("cpf")
    @classmethod
    def validate_cpf(cls, value: str) -> str:
        normalized = normalize_cpf(value)
        if not is_valid_cpf_cnpj(normalized):
            raise ValueError("CPF/CNPJ inválido")
        return normalized

    @field_validator("employee_code")
    @classmethod
    def normalize_code(cls, value: str) -> str:
        return value.strip().upper()


class EmployeePersonRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    cpf: str
    full_name: str


class SalaryHistoryRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    effective_date: date
    amount: Decimal
    family_allowance: Decimal
    reason: str


class SalaryHistoryCreate(BaseModel):
    model_config = ConfigDict(extra="ignore")

    effective_date: date
    amount: Decimal = Field(gt=0)
    family_allowance: Decimal = Field(default=Decimal("0.00"), ge=0)
    reason: str = Field(min_length=3, max_length=180)


class EmployeeUpdate(DailyRates):
    mei_contract_action: str | None = Field(default=None, pattern="^(keep|terminate)$")
    mei_contract_ids: list[int] | None = None
    mei_terminated_on: date | None = None
    mei_attachment_name: str | None = Field(default=None, max_length=240)
    mei_attachment_data_url: str | None = Field(default=None, max_length=14_000_000)
    family_allowance_eligible: bool | None = None
    company_id: int | None = None
    full_name: str | None = Field(default=None, min_length=3, max_length=180)
    employment_type_id: int | None = None
    result_center_id: int | None = None
    job_title: str | None = Field(default=None, min_length=2, max_length=120)
    admission_date: date | None = None
    termination_date: date | None = None
    status: EmploymentStatus | None = None
    daily_hours: Decimal | None = Field(default=None, gt=0, le=24)
    salary_base: Decimal | None = Field(default=None, ge=0)
    gratification: Decimal | None = Field(default=None, ge=0)
    cost_aid: Decimal | None = Field(default=None, ge=0)
    salary_mode: str | None = None
    notes: str | None = None
    email: str | None = Field(default=None, max_length=180)
    phone: str | None = Field(default=None, max_length=20)
    supervisor_name: str | None = None
    cep: str | None = None
    street: str | None = None
    address_number: str | None = None
    address_complement: str | None = None
    neighborhood: str | None = None
    city: str | None = None
    state: str | None = None
    bank_code: str | None = None
    bank_name: str | None = None
    bank_agency: str | None = None
    bank_account: str | None = None
    bank_account_digit: str | None = None
    pix_key_type: PixKeyType | None = None
    pix_key: str | None = None
    benefits: list[str] | None = None


class EmploymentTransitionCreate(DailyRates):
    effective_date: date
    employment_type_id: int
    result_center_id: int
    job_title: str = Field(min_length=2, max_length=120)
    supervisor_name: str = Field(default="", max_length=120)
    daily_hours: Decimal = Field(default=Decimal("8.80"), gt=0, le=24)
    salary_base: Decimal = Field(gt=0)
    gratification: Decimal = Field(default=Decimal("0.00"), ge=0)
    cost_aid: Decimal = Field(default=Decimal("0.00"), ge=0)
    benefits: list[str] = Field(default_factory=list)
    notes: str = ""


class EmploymentRead(DailyRates):
    family_allowance_eligible: bool = False
    family_allowance_amount: Decimal = Decimal("0.00")
    model_config = ConfigDict(from_attributes=True)

    id: int
    company_id: int
    employee_code: str
    job_title: str
    department: str
    admission_date: date
    termination_date: date | None
    status: EmploymentStatus
    daily_hours: Decimal
    salary_base: Decimal
    gratification: Decimal
    cost_aid: Decimal
    notes: str
    email: str
    phone: str
    supervisor_name: str
    cep: str
    street: str
    address_number: str
    address_complement: str
    neighborhood: str
    city: str
    state: str
    bank_code: str
    bank_name: str
    bank_agency: str
    bank_account: str
    bank_account_digit: str
    pix_key_type: PixKeyType
    pix_key: str
    benefits: list[str]
    salary_history: list[SalaryHistoryRead]
    employee: EmployeePersonRead
    employment_type: EmploymentTypeRead
    result_center: ResultCenterRead
