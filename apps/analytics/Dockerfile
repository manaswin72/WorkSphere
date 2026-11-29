FROM python:3.12-slim
RUN addgroup --system app && adduser --system --group app
WORKDIR /app
COPY apps/analytics/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY apps/analytics/app ./app
USER app
EXPOSE 8000
HEALTHCHECK CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/health')"
CMD ["uvicorn","app.main:app","--host","0.0.0.0","--port","8000"]
