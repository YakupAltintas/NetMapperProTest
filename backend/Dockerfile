FROM python:3.10-slim

WORKDIR /app

# Install system dependencies
# nmap: required for python-nmap
# libpcap-dev: often required for scapy
# gcc: for compiling some python extensions
RUN apt-get update && apt-get install -y \
    nmap \
    libpcap-dev \
    gcc \
    iproute2 \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

# Create directory for logs if not exists
RUN mkdir -p logs

EXPOSE 5555

CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "5555"]

