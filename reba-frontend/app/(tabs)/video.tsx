import React, { useState } from 'react';
import { StyleSheet, Text, View, TouchableOpacity, ActivityIndicator, Alert, ScrollView } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Video, ResizeMode } from 'expo-av';
import axios from 'axios';

export default function VideoScreen() {
  const [videoUri, setVideoUri] = useState(null);
  const [processedVideoUrl, setProcessedVideoUrl] = useState(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  // LOGLARINDAN ALDIĞIM IP ADRESİN (Farklıysa değiştir)
  const BACKEND_URL = "http://10.22.1.132:8000";

  const pickVideo = async () => {
    let permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (permissionResult.granted === false) {
      Alert.alert("İzin Gerekli", "Galerinize erişim izni vermeniz gerekiyor!");
      return;
    }

    let result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Videos,
      allowsEditing: false,
      quality: 1,
    });

    if (!result.canceled) {
      setVideoUri(result.assets[0].uri);
      setProcessedVideoUrl(null); // Yeni video seçilince eskisini temizle
    }
  };

  const analyzeVideo = async () => {
    if (!videoUri) return;
    setIsAnalyzing(true);
    
    let formData = new FormData();
    formData.append('file', {
      uri: videoUri,
      name: 'video.mp4',
      type: 'video/mp4',
    });

    try {
      const response = await axios.post(`${BACKEND_URL}/analyze-video/`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      if (response.data.durum === "basarili") {
        // Backend'den gelen statik url'yi tam adrese çeviriyoruz
        setProcessedVideoUrl(`${BACKEND_URL}${response.data.video_url}`);
      }
    } catch (error) {
      console.error(error);
      Alert.alert("Hata", "Video işlenemedi. Sunucu bağlantısını kontrol et.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      
      <View style={styles.header}>
        <TouchableOpacity style={styles.buttonMain} onPress={pickVideo}>
          <Text style={styles.buttonText}>Galeriden Video Seç</Text>
        </TouchableOpacity>
        
        {videoUri && !processedVideoUrl && !isAnalyzing && (
          <TouchableOpacity style={[styles.buttonMain, {backgroundColor: '#4CAF50', marginTop: 10}]} onPress={analyzeVideo}>
            <Text style={styles.buttonText}>Videoyu Analiz Et</Text>
          </TouchableOpacity>
        )}
      </View>

      {isAnalyzing && (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#2196F3" />
          <Text style={styles.loadingText}>
            Video kare kare işleniyor...{'\n'}Bu işlem videonun uzunluğuna göre biraz zaman alabilir.
          </Text>
        </View>
      )}

      {/* VİDEO OYNATICI */}
      {(videoUri || processedVideoUrl) && !isAnalyzing && (
        <View style={styles.videoWrapper}>
          <Text style={styles.videoTitle}>
            {processedVideoUrl ? "Analiz Edilmiş Video" : "Seçilen Video"}
          </Text>
          <View style={styles.videoContainer}>
            <Video
              style={styles.video}
              source={{ uri: processedVideoUrl ? processedVideoUrl : videoUri }}
              useNativeControls
              resizeMode={ResizeMode.CONTAIN}
              isLooping
            />
          </View>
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
  loadingContainer: {
    marginVertical: 30,
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  loadingText: {
    marginTop: 15,
    textAlign: 'center',
    fontSize: 16,
    color: '#555',
  },
  videoWrapper: {
    width: '100%',
    alignItems: 'center',
  },
  videoTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 10,
    color: '#333',
  },
  videoContainer: {
    width: '90%',
    height: 400,
    backgroundColor: '#000',
    borderRadius: 10,
    overflow: 'hidden',
    elevation: 5,
  },
  video: {
    flex: 1,
  }
});