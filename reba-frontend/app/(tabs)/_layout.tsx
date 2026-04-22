import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons'; // İkonlar için

export default function TabLayout() {
  return (
    <Tabs screenOptions={{ tabBarActiveTintColor: '#2196F3', headerShown: true }}>
      
      {/* 1. SEKMEMİZ: CANLI KAMERA (index.tsx) */}
      <Tabs.Screen
        name="index"
        options={{
          title: 'Canlı Analiz',
          tabBarLabel: 'Canlı',
          tabBarIcon: ({ color }) => <Ionicons name="camera" size={24} color={color} />,
        }}
      />

      {/* 2. SEKMEMİZ: FOTOĞRAF ANALİZİ (photo.tsx) */}
      <Tabs.Screen
        name="photo"
        options={{
          title: 'Fotoğraf Analizi',
          tabBarLabel: 'Fotoğraf',
          tabBarIcon: ({ color }) => <Ionicons name="image" size={24} color={color} />,
        }}
      />

      {/* 3. SEKMEMİZ: VİDEO ANALİZİ (video.tsx) */}
      <Tabs.Screen
        name="video"
        options={{
          title: 'Video Analizi',
          tabBarLabel: 'Video',
          tabBarIcon: ({ color }) => <Ionicons name="videocam" size={24} color={color} />,
        }}
      />
      
    </Tabs>
  );
}