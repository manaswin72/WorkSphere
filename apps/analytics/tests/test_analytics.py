from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)

def test_health():
    assert client.get("/health").status_code == 200

def test_analytics_requires_service_token():
    response = client.post("/api/v1/analytics", json={"organization_id":"org","tasks":[]})
    assert response.status_code == 401

def test_analytics_calculates_completed_and_workload():
    response = client.post(
        "/api/v1/analytics",
        headers={"x-service-token":"development-service-token"},
        json={"organization_id":"org","tasks":[
            {"id":"1","status":"DONE","assignee_id":"u1","cycle_minutes":60},
            {"id":"2","status":"TODO","assignee_id":"u1"}
        ]},
    )
    assert response.status_code == 200
    assert response.json()["completedTasks"] == 1
    assert response.json()["workload"] == {"u1":1}
