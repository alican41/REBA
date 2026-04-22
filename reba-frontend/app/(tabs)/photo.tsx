import React, { useState } from 'react';
import { StyleSheet, Text, View, TouchableOpacity, ActivityIndicator, Image, ScrollView, Alert } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import Svg, { Rect, Circle, Line, Text as SvgText } from 'react-native-svg';
import axios from 'axios';

export default function PhotoScreen() {
  const [image, setImage] = useState(null);
  const [imageSize, setImageSize] = useState({ width: 1, height: 1 }); // Orijinal resim boyutu (oranı korumak için)
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [apiResponse, setApiResponse] = useState(null);
  
  // Resmin ekranda kapladığı alan (SVG çizimi için gerekli)
  const [imageLayout, setImageLayout] = useState({ width: 0, height: 0 });

  // DİKKAT: KENDİ IP ADRESİNİ YAZMAYI UNUTMA!
  const BACKEND_URL = "http://10.22.1.132:8000/analyze-frame/";

  const pickImage = async () => {
    let permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (permissionResult.granted === false) {
      Alert.alert("İzin Gerekli", "Galerinize erişim izni vermeniz gerekiyor!");
      return;
    }

    let pickerResult = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: false, // Modelin tam fotoğrafı görmesi için kırpmayı kapattık
      quality: 0.8, 
    });

    if (!pickerResult.canceled) {
      const selectedAsset = pickerResult.assets[0];
      setImage(selectedAsset.uri);
      setImageSize({ width: selectedAsset.width, height: selectedAsset.height });
      setApiResponse(null); // Yeni resim seçildiğinde eski analizi temizle
    }
  };

  const analyzeImage = async () => {
    if (!image) return;
    setIsAnalyzing(true);
    
    let formData = new FormData();
    formData.append('file', {
      uri: image,
      name: 'photo.jpg',
      type: 'image/jpeg',
    });

    try {
      const response = await axios.post(BACKEND_URL, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      if (response.data.durum === "basarili") {
        setApiResponse(response.data);
      }
    } catch (error) {
      Alert.alert("Hata", "Sunucuya bağlanılamadı. API'nin çalıştığından ve IP'nin doğru olduğundan emin ol.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  // Çizimleri ekrandaki resim boyutuna göre ölçekleme
  const scaleCoords = (x, y) => {
    if (!apiResponse || imageLayout.width === 0) return { x: 0, y: 0 };
    const scaleX = imageLayout.width / apiResponse.resim_genislik;
    const scaleY = imageLayout.height / apiResponse.resim_yukseklik;
    return { x: x * scaleX, y: y * scaleY };
  };

  const getRiskColor = (score) => score <= 3 ? "#00FF00" : score <= 7 ? "#FFFF00" : "#FF0000";
  const getRiskLabel = (score) => score <= 3 ? "DÜŞÜK" : score <= 7 ? "ORTA" : "YÜKSEK";

  const SKELETON_CONNECTIONS = [
    [5, 7], [7, 9], [6, 8], [8, 10], 
    [11, 13], [13, 15], [12, 14], [14, 16],
    [5, 6], [11, 12], [5, 11], [6, 12]
  ];

  return (
    <ScrollView contentContainerStyle={styles.container}>
      
      {/* Üst Kısım: Seçim Butonları */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.buttonMain} onPress={pickImage}>
          <Text style={styles.buttonText}>Galeriden Fotoğraf Seç</Text>
        </TouchableOpacity>
        
        {image && !apiResponse && !isAnalyzing && (
          <TouchableOpacity style={[styles.buttonMain, {backgroundColor: '#4CAF50', marginTop: 10}]} onPress={analyzeImage}>
            <Text style={styles.buttonText}>Analizi Başlat</Text>
          </TouchableOpacity>
        )}
      </View>

      {isAnalyzing && (
        <View style={{ marginVertical: 20 }}>
          <ActivityIndicator size="large" color="#2196F3" />
          <Text style={{ marginTop: 10 }}>Fotoğraf İşleniyor...</Text>
        </View>
      )}

      {/* Resim ve SVG Çizim Katmanı */}
      {image && (
        <View 
          style={[styles.imageContainer, { aspectRatio: imageSize.width / imageSize.height }]}
          onLayout={(e) => setImageLayout(e.nativeEvent.layout)}
        >
          <Image source={{ uri: image }} style={styles.image} />
          
          {/* Sadece analiz bittiğinde SVG'yi çiz */}
          {apiResponse && (
            <Svg height="100%" width="100%" style={StyleSheet.absoluteFill}>
              {apiResponse.sonuclar.map((kisi, index) => {
                const [x1, y1, x2, y2] = kisi.kutu_koordinatlari;
                const topLeft = scaleCoords(x1, y1);
                const bottomRight = scaleCoords(x2, y2);
                const color = getRiskColor(kisi.reba_skoru);
                
                return (
                  <React.Fragment key={index}>
                    {/* Risk Kutusu */}
                    <Rect x={topLeft.x} y={topLeft.y} width={bottomRight.x - topLeft.x} height={bottomRight.y - topLeft.y} stroke={color} strokeWidth="3" fill="transparent" />
                    
                    {/* Kemikler */}
                    {SKELETON_CONNECTIONS.map(([p1, p2], i) => {
                      const pt1 = kisi.iskelet_noktalari[p1];
                      const pt2 = kisi.iskelet_noktalari[p2];
                      if (pt1[2] > 0.3 && pt2[2] > 0.3) {
                        const c1 = scaleCoords(pt1[0], pt1[1]);
                        const c2 = scaleCoords(pt2[0], pt2[1]);
                        return <Line key={`l-${i}`} x1={c1.x} y1={c1.y} x2={c2.x} y2={c2.y} stroke="#2196F3" strokeWidth="3" />;
                      }
                    })}

                    {/* Eklemler */}
                    {kisi.iskelet_noktalari.map((kp, i) => {
                      if (i < 5 || kp[2] < 0.3) return null; 
                      const c = scaleCoords(kp[0], kp[1]);
                      return <Circle key={`circle-${i}`} cx={c.x} cy={c.y} r="4" fill="#FF9800" />;
                    })}
                  </React.Fragment>
                );
              })}
            </Svg>
          )}
        </View>
      )}

      {/* Alt Kısım: Sonuç Paneli */}
      {apiResponse && (
         <View style={styles.resultContainer}>
           <Text style={styles.resultTitle}>Analiz Sonucu</Text>
           <Text style={{marginBottom: 10}}>Tespit Edilen Kişi Sayısı: {apiResponse.tespit_edilen_kisi_sayisi}</Text>
           
           {apiResponse.sonuclar.map((kisi, index) => (
             <View key={index} style={[styles.personCard, { borderLeftColor: getRiskColor(kisi.reba_skoru), borderLeftWidth: 5 }]}>
                <Text style={styles.scoreText}>
                  Kişi {kisi.kisi_id + 1} - REBA Skoru: {kisi.reba_skoru} ({getRiskLabel(kisi.reba_skoru)})
                </Text>
                {/* Detaylı açılar eklenebilir, şimdilik sadece skoru gösteriyoruz */}
             </View>
           ))}
         </View>
      )}

    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    alignItems: 'center',
    paddingTop: 20,
    paddingBottom: 40,
    backgroundColor: '#f5f5f5',
  },
  header: {
    alignItems: 'center',
    marginBottom: 20,
  },
  buttonMain: {
    backgroundColor: '#2196F3',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 10,
    elevation: 3,
  },
  buttonText: {
    color: 'white',
    fontWeight: 'bold',
    fontSize: 16,
  },
  // Resmin oranını koruması ve SVG'nin tam üstüne oturması için kritik stil
  imageContainer: {
    width: '90%', 
    backgroundColor: '#000',
    borderRadius: 10,
    overflow: 'hidden',
    position: 'relative',
    elevation: 5,
  },
  image: {
    width: '100%',
    height: '100%',
  },
  resultContainer: {
    marginTop: 20,
    padding: 15,
    backgroundColor: 'white',
    borderRadius: 10,
    width: '90%',
    elevation: 3,
  },
  resultTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 10,
    textAlign: 'center',
  },
  personCard: {
    marginTop: 10,
    padding: 15,
    backgroundColor: '#f9f9f9',
    borderRadius: 5,
  },
  scoreText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
  }
});