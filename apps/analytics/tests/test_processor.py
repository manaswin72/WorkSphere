import csv
from app.activity_processor import process

def test_processor_streams_csv(tmp_path):
    source = tmp_path / "tasks.csv"
    json_output = tmp_path / "report.json"
    csv_output = tmp_path / "report.csv"
    source.write_text("task_id,status,assignee_id,due_at\n1,DONE,u1,2024-01-01T00:00:00Z\n2,TODO,u2,2020-01-01T00:00:00Z\n")
    result = process(str(source), str(json_output), str(csv_output))
    assert result["tasksByStatus"] == {"DONE": 1, "TODO": 1}
    assert result["overdueTasks"] == 1
    assert json_output.exists() and csv_output.exists()
