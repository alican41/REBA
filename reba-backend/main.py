from fastapi import FastAPI, UploadFile, File
from fastapi.staticfiles import StaticFiles
from ultralytics import YOLO
import uvicorn
import cv2
import numpy as np
import os
import tempfile
import time

from reba_engine import RebaAnalyzer, get_midpoint, get_vertical_angle, calculate_angle_3d

app = FastAPI(title="REBA Postür Analiz API")

# DÜZELTME: İşlenen videoların barınacağı 'static' klasörünü oluştur ve dışarıya aç
os.makedirs("static", exist_ok=True)
app.mount("/static", StaticFiles(directory="static"), name="static")

print("Model ve Analiz Motoru yükleniyor...")
model = YOLO('yolov8n-pose.pt')
analyzer = RebaAnalyzer()
print("Sistem başarıyla yüklendi ve hazır!")

@app.get("/")
def read_root():
    return {"mesaj": "REBA API başarıyla çalışıyor!"}

@app.post("/analyze-frame/")
async def analyze_frame(file: UploadFile = File(...)):
    contents = await file.read()
    nparr = np.frombuffer(contents, np.uint8)
    frame = cv2.imdecode(nparr, cv2.IMREAD_COLOR)

    resim_yukseklik, resim_genislik = frame.shape[:2]
    results = model(frame, verbose=False)
    analiz_sonuclari = []

    for result in results:
        kpts_data = result.keypoints.data.cpu().numpy()
        boxes = result.boxes.xyxy.cpu().numpy().astype(int)

        for i, kpts in enumerate(kpts_data):
            if kpts[5][2] < 0.3 or kpts[11][2] < 0.3: continue 

            neck_base = get_midpoint(kpts[5][:2], kpts[6][:2])
            hip_center = get_midpoint(kpts[11][:2], kpts[12][:2])

            angles = {
                'neck': float(get_vertical_angle(kpts[0][:2], neck_base)),
                'trunk': float(get_vertical_angle(neck_base, hip_center)),
                'ua': float(get_vertical_angle(kpts[6][:2], kpts[8][:2])) if kpts[8][2] > 0.5 else 0.0,
                'la': float(calculate_angle_3d(kpts[6][:2], kpts[8][:2], kpts[10][:2])) if kpts[10][2] > 0.5 else 90.0,
                'wrist': 10.0,
                'legs': float(abs(180 - calculate_angle_3d(kpts[12][:2], kpts[14][:2], kpts[16][:2]))) if kpts[14][2] > 0.5 else 0.0
            }

            final_score = int(analyzer.get_scores(angles, load_kg=0))
            analiz_sonuclari.append({
                "kisi_id": int(i),
                "reba_skoru": final_score,
                "kutu_koordinatlari": boxes[i].tolist(),
                "iskelet_noktalari": kpts.tolist()
            })

    return {
        "durum": "basarili", 
        "resim_genislik": resim_genislik,
        "resim_yukseklik": resim_yukseklik,
        "tespit_edilen_kisi_sayisi": len(analiz_sonuclari), 
        "sonuclar": analiz_sonuclari
    }

@app.post("/analyze-video/")
async def analyze_video(file: UploadFile = File(...)):
    temp_input = tempfile.NamedTemporaryFile(delete=False, suffix=".mp4")
    temp_input.write(await file.read())
    temp_input.close()
    
    # Her video için benzersiz bir isim üret
    output_filename = f"analiz_{int(time.time())}.mp4"
    output_path = os.path.join("static", output_filename)
    
    cap = cv2.VideoCapture(temp_input.name)
    width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    fps = int(cap.get(cv2.CAP_PROP_FPS))
    
    fourcc = cv2.VideoWriter_fourcc(*'mp4v')
    out = cv2.VideoWriter(output_path, fourcc, fps, (width, height))

    SKELETON_CONNECTIONS = [
        (5, 7), (7, 9), (6, 8), (8, 10), 
        (11, 13), (13, 15), (12, 14), (14, 16),
        (5, 6), (11, 12), (5, 11), (6, 12)
    ]

    while cap.isOpened():
        ret, frame = cap.read()
        if not ret: break

        results = model(frame, verbose=False)
        annotated_frame = frame.copy()

        for result in results:
            kpts_data = result.keypoints.data.cpu().numpy()
            boxes = result.boxes.xyxy.cpu().numpy().astype(int)

            for i, kpts in enumerate(kpts_data):
                if kpts[5][2] < 0.3 or kpts[11][2] < 0.3: continue

                neck_base = get_midpoint(kpts[5][:2], kpts[6][:2])
                hip_center = get_midpoint(kpts[11][:2], kpts[12][:2])

                angles = {
                    'neck': get_vertical_angle(kpts[0][:2], neck_base),
                    'trunk': get_vertical_angle(neck_base, hip_center),
                    'ua': get_vertical_angle(kpts[6][:2], kpts[8][:2]) if kpts[8][2] > 0.5 else 0,
                    'la': calculate_angle_3d(kpts[6][:2], kpts[8][:2], kpts[10][:2]) if kpts[10][2] > 0.5 else 90,
                    'wrist': 10,
                    'legs': abs(180 - calculate_angle_3d(kpts[12][:2], kpts[14][:2], kpts[16][:2])) if kpts[14][2] > 0.5 else 0
                }

                score = int(analyzer.get_scores(angles, load_kg=0))
                
                if score <= 3: color, txt = (0, 255, 0), "DUSUK"
                elif score <= 7: color, txt = (0, 255, 255), "ORTA"
                else: color, txt = (0, 0, 255), "YUKSEK"

                box = boxes[i]
                x, y = box[0], box[1]

                cv2.rectangle(annotated_frame, (x, y), (box[2], box[3]), color, 2)
                cv2.rectangle(annotated_frame, (x, y-30), (x+250, y), color, -1)
                cv2.putText(annotated_frame, f"REBA: {score} ({txt})", (x+5, y-8), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0,0,0), 2)

                for p1, p2 in SKELETON_CONNECTIONS:
                    pt1, pt2 = kpts[p1], kpts[p2]
                    if pt1[2] > 0.3 and pt2[2] > 0.3:
                        cv2.line(annotated_frame, (int(pt1[0]), int(pt1[1])), (int(pt2[0]), int(pt2[1])), (243, 150, 33), 3)

        out.write(annotated_frame)

    cap.release()
    out.release()
    os.remove(temp_input.name)
    
    # DÜZELTME: Artık videonun kendisini değil, izlenebilecek URL adresini yolluyoruz
    return {"durum": "basarili", "video_url": f"/static/{output_filename}"}

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8000)