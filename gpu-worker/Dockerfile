# Central Dark — GPU worker. Correr na Northflank com GPU.
# South: pytorch base traz CUDA 12.4 + torch; por cima instalamos diffusers.
FROM pytorch/pytorch:2.5.1-cuda12.4-cudnn9-runtime

WORKDIR /gpu-worker

ENV PYTHONUNBUFFERED=1 \
    HF_HOME=/models \
    PORT=8000

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY app.py .

EXPOSE 8000
CMD ["python", "app.py"]
