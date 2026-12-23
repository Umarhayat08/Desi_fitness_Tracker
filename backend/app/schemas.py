from pydantic import BaseModel, Field


class MealCreate(BaseModel):
    log_date: str = Field(..., min_length=10, max_length=10, description="YYYY-MM-DD")
    food_id: str
    quantity: float = Field(1.0, gt=0, le=20)


class ActivityCreate(BaseModel):
    log_date: str = Field(..., min_length=10, max_length=10, description="YYYY-MM-DD")
    activity_type: str = Field("Walk / Jog Intervals", min_length=2)
    distance_km: float = Field(..., ge=0, le=100)
    duration_min: int = Field(..., ge=1, le=1440)
    weight_kg: float = Field(70.0, gt=20, le=250)

class TargetRequest(BaseModel):
    sex: str = Field(..., pattern="^(male|female)$")
    age: int = Field(..., ge=12, le=100)
    height_cm: float = Field(..., ge=100, le=250)
    weight_kg: float = Field(..., ge=30, le=250)
    activity_factor: float = Field(1.375, ge=1.2, le=1.9)
    goal: str = Field("maintain", pattern="^(lose|maintain|gain)$")


class CoachNoteCreate(BaseModel):
    log_date: str = Field(..., min_length=10, max_length=10)
    client_name: str = Field(..., min_length=2, max_length=80)
    note: str = Field(..., min_length=2, max_length=500)