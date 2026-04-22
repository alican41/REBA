import numpy as np

def get_midpoint(p1, p2):
    return [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2]

def get_vertical_angle(p_top, p_bottom):
    vec = np.array(p_top) - np.array(p_bottom)
    vertical = np.array([0, -1])
    norm = np.linalg.norm(vec)
    if norm == 0: return 0
    vec_u = vec / norm
    cosine = np.dot(vec_u, vertical)
    return np.degrees(np.arccos(np.clip(cosine, -1.0, 1.0)))

def calculate_angle_3d(a, b, c):
    a, b, c = np.array(a), np.array(b), np.array(c)
    ba, bc = a - b, c - b
    norm_ba = np.linalg.norm(ba)
    norm_bc = np.linalg.norm(bc)
    if norm_ba == 0 or norm_bc == 0: return 0
    cosine = np.dot(ba, bc) / (norm_ba * norm_bc)
    return np.degrees(np.arccos(np.clip(cosine, -1.0, 1.0)))

class RebaAnalyzer:
    def __init__(self):
        # REBA Standart Tabloları
        self.TABLE_A = [[1,2,3],[2,3,4],[3,4,5],[4,5,6],[5,6,7]]
        self.TABLE_B = [[1,2],[1,2],[3,4],[4,5],[6,7],[7,8]]
        self.TABLE_C = [
            [1,1,1,2,3,3,4,5,6,7,7,7], [1,2,2,3,4,4,5,6,6,7,7,8],
            [2,3,3,3,4,5,6,7,7,8,8,8], [3,4,4,4,5,6,7,8,8,9,9,9],
            [4,4,4,5,6,7,8,8,9,9,9,9], [6,6,6,7,8,8,9,9,10,10,10,10],
            [7,7,7,8,9,9,9,10,10,11,11,11], [8,8,8,9,10,10,10,10,11,11,11,11],
            [9,9,9,10,10,10,11,11,11,12,12,12], [10,10,10,11,11,11,11,12,12,12,12,12],
            [11,11,11,11,12,12,12,12,12,12,12,12], [12,12,12,12,12,12,12,12,12,12,12,12]
        ]

    def get_scores(self, angles, load_kg=0):
        # --- Grup A Hesapla (Boyun, Gövde, Bacak) ---
        s_neck = 1 if angles['neck'] <= 20 else 2
        
        s_trunk = 1
        if 0 < angles['trunk'] <= 20: s_trunk = 2
        elif 20 < angles['trunk'] <= 60: s_trunk = 3
        elif angles['trunk'] > 60: s_trunk = 4
        
        s_leg = 1 if angles['legs'] < 60 else 2

        idx_t, idx_n = min(s_trunk, 5)-1, min(s_neck, 3)-1
        t_a = self.TABLE_A[idx_t][idx_n]
        if s_leg >= 2: t_a += 1
        
        s_load = 0
        if load_kg >= 5: s_load = 1
        if load_kg >= 10: s_load = 2
        score_a = t_a + s_load

        # --- Grup B Hesapla (Üst Kol, Alt Kol, Bilek) ---
        s_ua = 1
        if 20 < angles['ua'] <= 45: s_ua = 2
        elif 45 < angles['ua'] <= 90: s_ua = 3
        elif angles['ua'] > 90: s_ua = 4

        s_la = 1 if 60 <= angles['la'] <= 100 else 2
        s_wrist = 1 if angles.get('wrist', 10) <= 15 else 2

        idx_ua, idx_la = min(s_ua, 6)-1, min(s_la, 2)-1
        t_b = self.TABLE_B[idx_ua][idx_la]
        if s_wrist >= 2: t_b += 1
        
        s_coup = 0 if s_load == 0 else 1
        score_b = t_b + s_coup

        # --- Final C Tablosu ---
        idx_a, idx_b = min(score_a, 12)-1, min(score_b, 12)-1
        score_c = self.TABLE_C[idx_a][idx_b]
        
        return score_c + 1  # +1 Statik/Tekrarlı aktivite eklentisi