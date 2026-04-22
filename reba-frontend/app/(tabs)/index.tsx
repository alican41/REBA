import React, { useState, useRef, useEffect, useLayoutEffect } from 'react';
import { StyleSheet, Text, View, TouchableOpacity, ActivityIndicator } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import Svg, { Rect, Circle, Line, Text as SvgText } from 'react-native-svg';
import { useNavigation } from 'expo-router'; // Navigasyon kontrolü için
import { Ionicons } from '@expo/vector-icons'; // İkon için
import axios from 'axios';

export default function LiveCameraScreen() {
  const [permission, requestPermission] = useCameraPermissions();
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [apiResponse, setApiResponse] = useState(null);
  const cameraRef = useRef(null);
  const navigation = useNavigation();
  
  // Döngü kontrolü için kritik Referans
  const isAnalyzingRef = useRef(false);
  const [cameraLayout, setCameraLayout] = useState({ width: 0, height: 0 });
  
  const BACKEND_URL = "http://10.22.1.132:8000/analyze-frame/"; // Kendi IP adresini yazmayı unutma!

  // Analizi Başlatma/Durdurma Fonksiyonu
  const toggleAnalysis = () => {
    const nextState = !isAnalyzingRef.current;
    isAnalyzingRef.current = nextState;
    setIsAnalyzing(nextState);
    
    if (!nextState) {
      setApiResponse(null);
    }
  };

  // Üst menüdeki (Header) durdurma butonunu dinamik olarak ayarla
  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        isAnalyzing ? (
          <TouchableOpacity onPress={toggleAnalysis} style={{ marginRight: 20 }}>
            <Ionicons name="stop-circle" size={32} color="#F44336" />
          </TouchableOpacity>
        ) : null
      ),
    });
  }, [navigation, isAnalyzing]);

  useEffect(() => {
    let timeoutId;
    
    const processFrame = async () => {
      // Her adımda durdurulup durdurulmadığını kontrol et
      if (!isAnalyzingRef.current || !cameraRef.current) return;

      try {
        const photo = await cameraRef.current.takePictureAsync({ 
          quality: 0.2, // Hız için kaliteyi biraz daha düşürdük
          skipProcessing: true 
        });
        
        let formData = new FormData();
        formData.append('file', {
          uri: photo.uri,
          name: 'frame.jpg',
          type: 'image/jpeg',
        });

        const response = await axios.post(BACKEND_URL, formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });

        if (isAnalyzingRef.current && response.data.durum === "basarili") {
          setApiResponse(response.data);
        }
      } catch (error) {
        console.log("Kare işlenemedi.");
      } finally {
        if (isAnalyzingRef.current) {
          timeoutId = setTimeout(processFrame, 150); // 150ms gecikme ile yeni kare
        }
      }
    };

    if (isAnalyzing) {
      processFrame();
    }
    
    return () => clearTimeout(timeoutId);
  }, [isAnalyzing]);

  if (!permission) return <View />;
  if (!permission.granted) {
    return (
      <View style={styles.permissionContainer}>
        <TouchableOpacity style={styles.buttonMain} onPress={requestPermission}>
          <Text style={styles.buttonText}>Kamera İzni Ver</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // Koordinat Ölçekleme ve Diğer Yardımcı Fonksiyonlar (Aynı kalıyor)
  const scaleCoords = (x, y) => {
    if (!apiResponse || cameraLayout.width === 0) return { x: 0, y: 0 };
    const scaleX = cameraLayout.width / apiResponse.resim_genislik;
    const scaleY = cameraLayout.height / apiResponse.resim_yukseklik;
    return { x: x * scaleX, y: y * scaleY };
  };

  const getRiskColor = (score) => score <= 3 ? "#00FF00" : score <= 7 ? "#FFFF00" : "#FF0000";
  const getRiskLabel = (score) => score <= 3 ? "DÜŞÜK" : score <= 7 ? "ORTA" : "YÜKSEK";

  const SKELETON_CONNECTIONS = [
    [5, 7], [7, 9], [6, 8], [8, 10], [11, 13], [13, 15], 
    [12, 14], [14, 16], [5, 6], [11, 12], [5, 11], [6, 12]
  ];

  return (
    <View style={styles.container}>
      <CameraView 
        style={styles.camera} 
        facing="back" 
        ref={cameraRef}
        onLayout={(e) => setCameraLayout(e.nativeEvent.layout)}
      >
        {apiResponse && isAnalyzing && (
          <Svg height="100%" width="100%" style={StyleSheet.absoluteFill}>
            {apiResponse.sonuclar.map((kisi, index) => {
              const [x1, y1, x2, y2] = kisi.kutu_koordinatlari;
              const topLeft = scaleCoords(x1, y1);
              const bottomRight = scaleCoords(x2, y2);
              const color = getRiskColor(kisi.reba_skoru);
              
              return (
                <React.Fragment key={index}>
                  <Rect x={topLeft.x} y={topLeft.y} width={bottomRight.x - topLeft.x} height={bottomRight.y - topLeft.y} stroke={color} strokeWidth="3" fill="transparent" />
                  <Rect x={topLeft.x} y={topLeft.y - 25} width={150} height="25" fill={color} />
                  <SvgText x={topLeft.x + 5} y={topLeft.y - 7} fill="black" fontSize="14" fontWeight="bold">
                    {`REBA: ${kisi.reba_skoru} (${getRiskLabel(kisi.reba_skoru)})`}
                  </SvgText>

                  {SKELETON_CONNECTIONS.map(([p1, p2], i) => {
                    const pt1 = kisi.iskelet_noktalari[p1];
                    const pt2 = kisi.iskelet_noktalari[p2];
                    if (pt1[2] > 0.3 && pt2[2] > 0.3) {
                      const c1 = scaleCoords(pt1[0], pt1[1]);
                      const c2 = scaleCoords(pt2[0], pt2[1]);
                      return <Line key={`l-${i}`} x1={c1.x} y1={c1.y} x2={c2.x} y2={c2.y} stroke="#2196F3" strokeWidth="3" />;
                    }
                  })}
                </React.Fragment>
              );
            })}
          </Svg>
        )}

        {/* Başlat Butonu (Sadece analiz kapalıyken görünür) */}
        {!isAnalyzing && (
          <View style={styles.overlayCenter}>
            <TouchableOpacity style={styles.buttonMain} onPress={toggleAnalysis}>
              <Ionicons name="play" size={24} color="white" style={{marginRight: 10}} />
              <Text style={styles.buttonText}>Canlı Analizi Başlat</Text>
            </TouchableOpacity>
          </View>
        )}
      </CameraView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  camera: { flex: 1 },
  permissionContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  overlayCenter: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.2)'
  },
  buttonMain: {
    flexDirection: 'row',
    backgroundColor: '#2196F3',
    paddingHorizontal: 30,
    paddingVertical: 15,
    borderRadius: 30,
    alignItems: 'center',
    elevation: 10,
  },
  buttonText: { color: 'white', fontWeight: 'bold', fontSize: 18 },
});