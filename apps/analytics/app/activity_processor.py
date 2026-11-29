import csv
import json
from datetime import datetime
from pathlib import Path
from typing import Iterator

def read_csv(path: str) -> Iterator[dict]:
    with open(path, "r", newline="", encoding="utf-8") as source:
        reader = csv.DictReader(source)
        required = {"task_id", "status", "assignee_id", "due_at"}
        if not reader.fieldnames or not required.issubset(reader.fieldnames):
            raise ValueError(f"CSV must contain columns: {sorted(required)}")
        for row in reader:
            yield row

def process(path: str, json_output: str, csv_output: str) -> dict:
    totals: dict[str, int] = {}
    overdue = 0
    now = datetime.now()
    with open(json_output, "w", encoding="utf-8") as report, open(csv_output, "w", newline="", encoding="utf-8") as csv_file:
        writer = csv.DictWriter(csv_file, fieldnames=["task_id", "status", "assignee_id", "overdue"])
        writer.writeheader()
        for row in read_csv(path):
            status = row["status"].upper()
            totals[status] = totals.get(status, 0) + 1
            is_overdue = False
            if row["due_at"] and status != "DONE":
                try:
                    is_overdue = datetime.fromisoformat(row["due_at"].replace("Z", "+00:00")).replace(tzinfo=None) < now
                except ValueError:
                    raise ValueError(f"Invalid due_at for task {row['task_id']}")
            overdue += int(is_overdue)
            writer.writerow({"task_id":row["task_id"],"status":status,"assignee_id":row["assignee_id"],"overdue":str(is_overdue).lower()})
        summary = {"tasksByStatus": totals, "overdueTasks": overdue}
        json.dump(summary, report)
    return summary
