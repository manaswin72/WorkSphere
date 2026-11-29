from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel, Field
from datetime import datetime, timezone
from typing import Optional
import os

app = FastAPI(title="WorkSphere Analytics", version="1")
SERVICE_TOKEN = os.getenv("ANALYTICS_SERVICE_TOKEN", "development-service-token")

class Task(BaseModel):
    id: str
    status: str
    assignee_id: Optional[str] = None
    due_at: Optional[datetime] = None
    cycle_minutes: Optional[float] = Field(default=None, ge=0)

class AnalyticsRequest(BaseModel):
    organization_id: str
    tasks: list[Task]

def authenticate(x_service_token: Optional[str]):
    if x_service_token != SERVICE_TOKEN:
        raise HTTPException(status_code=401, detail="Invalid service token")

@app.get("/health")
def health():
    return {"status": "ok", "service": "worksphere-analytics"}

@app.get("/ready")
def ready():
    return {"status": "ready"}

@app.post("/api/v1/analytics")
def analytics(payload: AnalyticsRequest, x_service_token: Optional[str] = Header(default=None)):
    authenticate(x_service_token)
    now = datetime.now(timezone.utc)
    overdue = [task.id for task in payload.tasks if task.due_at and task.due_at < now and task.status != "DONE"]
    completed = sum(task.status == "DONE" for task in payload.tasks)
    times = [task.cycle_minutes for task in payload.tasks if task.cycle_minutes is not None]
    workload: dict[str, int] = {}
    for task in payload.tasks:
        if task.status != "DONE" and task.assignee_id:
            workload[task.assignee_id] = workload.get(task.assignee_id, 0) + 1
    return {
        "organizationId": payload.organization_id,
        "projectHealth": "healthy" if len(overdue) == 0 else "at_risk",
        "completedTasks": completed,
        "overdueTaskIds": overdue,
        "workload": workload,
        "averageCycleMinutes": round(sum(times) / len(times), 2) if times else 0,
    }
