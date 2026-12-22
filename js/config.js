// =========================================================================
// CONFIGURAÇÕES GLOBAIS, MODALIDADES, FORMAÇÕES E UNIFORMES
// =========================================================================

export const CUSTOM_FIREBASE_CONFIG = {
    apiKey: "AIzaSyDNmCdCUx-JVeT-nhqlyIQWn49COyzc4os",
    authDomain: "escalacao-fc-73264.firebaseapp.com",
    projectId: "escalacao-fc-73264",
    storageBucket: "escalacao-fc-73264.firebasestorage.app",
    messagingSenderId: "545135406935",
    appId: "1:545135406935:web:24b7bdc5d291400a8c1812",
    measurementId: "G-EM3TS2Q84V"
};

export const DEFAULT_ROOM_ID = 'time_principal';
export const LOCAL_STORAGE_PREFIX = 'escalacao_fc_v3_';
export const LEGACY_LOCAL_STORAGE_KEY = 'escalacao_fc_github_v2';

export const OUTFIELD_SKILLS = [
    { key: 'vel', label: 'Velocidade' },
    { key: 'chu', label: 'Chute' },
    { key: 'pas', label: 'Passe' },
    { key: 'dri', label: 'Drible' },
    { key: 'def', label: 'Defesa' },
    { key: 'fis', label: 'Físico' }
];

export const GK_SKILLS = [
    { key: 'ref', label: 'Reflexo' },
    { key: 'ela', label: 'Elasticidade' },
    { key: 'man', label: 'Manejo' },
    { key: 'rep', label: 'Reposição' },
    { key: 'pos', label: 'Posicionamento' },
    { key: 'sai', label: 'Saída do Gol' }
];

export const MODALITIES = {
    '11': {
        id: '11',
        label: 'Campo 11',
        count: 11,
        defaultFormation: '4-3-3',
        formations: {
            '4-3-3': [
                { role: 'GOL', label: 'Goleiro', x: 50, y: 88 },
                { role: 'LE', label: 'Lateral Esq.', x: 16, y: 71 },
                { role: 'ZAG', label: 'Zagueiro Esq.', x: 38, y: 74 },
                { role: 'ZAG', label: 'Zagueiro Dir.', x: 62, y: 74 },
                { role: 'LD', label: 'Lateral Dir.', x: 84, y: 71 },
                { role: 'MEI', label: 'Meia Esq.', x: 24, y: 50 },
                { role: 'VOL', label: 'Volante', x: 50, y: 55 },
                { role: 'MEI', label: 'Meia Dir.', x: 76, y: 50 },
                { role: 'PE', label: 'Ponta Esq.', x: 20, y: 24 },
                { role: 'ATA', label: 'Centroavante', x: 50, y: 18 },
                { role: 'PD', label: 'Ponta Dir.', x: 80, y: 24 }
            ],
            '4-4-2': [
                { role: 'GOL', label: 'Goleiro', x: 50, y: 88 },
                { role: 'LE', label: 'Lateral Esq.', x: 16, y: 71 },
                { role: 'ZAG', label: 'Zagueiro Esq.', x: 38, y: 74 },
                { role: 'ZAG', label: 'Zagueiro Dir.', x: 62, y: 74 },
                { role: 'LD', label: 'Lateral Dir.', x: 84, y: 71 },
                { role: 'ME', label: 'Meia Esq.', x: 16, y: 48 },
                { role: 'VOL', label: 'Volante Esq.', x: 38, y: 52 },
                { role: 'VOL', label: 'Volante Dir.', x: 62, y: 52 },
                { role: 'MD', label: 'Meia Dir.', x: 84, y: 48 },
                { role: 'ATA', label: 'Atacante Esq.', x: 35, y: 22 },
                { role: 'ATA', label: 'Atacante Dir.', x: 65, y: 22 }
            ],
            '3-5-2': [
                { role: 'GOL', label: 'Goleiro', x: 50, y: 88 },
                { role: 'ZAG', label: 'Zagueiro Esq.', x: 24, y: 73 },
                { role: 'ZAG', label: 'Zagueiro Central', x: 50, y: 75 },
                { role: 'ZAG', label: 'Zagueiro Dir.', x: 76, y: 73 },
                { role: 'ALA', label: 'Ala Esq.', x: 14, y: 49 },
                { role: 'VOL', label: 'Volante Esq.', x: 36, y: 55 },
                { role: 'VOL', label: 'Volante Dir.', x: 64, y: 55 },
                { role: 'ALA', label: 'Ala Dir.', x: 86, y: 49 },
                { role: 'MEI', label: 'Meia Armador', x: 50, y: 39 },
                { role: 'ATA', label: 'Atacante Esq.', x: 35, y: 20 },
                { role: 'ATA', label: 'Atacante Dir.', x: 65, y: 20 }
            ],
            '4-2-3-1': [
                { role: 'GOL', label: 'Goleiro', x: 50, y: 88 },
                { role: 'LE', label: 'Lateral Esq.', x: 16, y: 72 },
                { role: 'ZAG', label: 'Zagueiro Esq.', x: 38, y: 75 },
                { role: 'ZAG', label: 'Zagueiro Dir.', x: 62, y: 75 },
                { role: 'LD', label: 'Lateral Dir.', x: 84, y: 72 },
                { role: 'VOL', label: 'Volante Esq.', x: 36, y: 56 },
                { role: 'VOL', label: 'Volante Dir.', x: 64, y: 56 },
                { role: 'MEI', label: 'Meia Esq.', x: 20, y: 37 },
                { role: 'MEI', label: 'Meia Central', x: 50, y: 37 },
                { role: 'MEI', label: 'Meia Dir.', x: 80, y: 37 },
                { role: 'ATA', label: 'Centroavante', x: 50, y: 18 }
            ]
        }
    },
    '7': {
        id: '7',
        label: 'Fut7',
        count: 7,
        defaultFormation: '2-3-1',
        formations: {
            '2-3-1': [
                { role: 'GOL', label: 'Goleiro', x: 50, y: 88 },
                { role: 'ZAG', label: 'Fixo Esq.', x: 32, y: 71 },
                { role: 'ZAG', label: 'Fixo Dir.', x: 68, y: 71 },
                { role: 'ALA', label: 'Ala Esq.', x: 18, y: 47 },
                { role: 'MEI', label: 'Meia Central', x: 50, y: 49 },
                { role: 'ALA', label: 'Ala Dir.', x: 82, y: 47 },
                { role: 'ATA', label: 'Pivô / Atacante', x: 50, y: 20 }
            ],
            '3-2-1': [
                { role: 'GOL', label: 'Goleiro', x: 50, y: 88 },
                { role: 'ALA', label: 'Ala Esq.', x: 20, y: 69 },
                { role: 'ZAG', label: 'Fixo Central', x: 50, y: 73 },
                { role: 'ALA', label: 'Ala Dir.', x: 80, y: 69 },
                { role: 'MEI', label: 'Meia Esq.', x: 33, y: 45 },
                { role: 'MEI', label: 'Meia Dir.', x: 67, y: 45 },
                { role: 'ATA', label: 'Atacante', x: 50, y: 20 }
            ],
            '2-2-2': [
                { role: 'GOL', label: 'Goleiro', x: 50, y: 88 },
                { role: 'ZAG', label: 'Zagueiro Esq.', x: 32, y: 72 },
                { role: 'ZAG', label: 'Zagueiro Dir.', x: 68, y: 72 },
                { role: 'MEI', label: 'Meia Esq.', x: 28, y: 47 },
                { role: 'MEI', label: 'Meia Dir.', x: 72, y: 47 },
                { role: 'ATA', label: 'Atacante Esq.', x: 34, y: 21 },
                { role: 'ATA', label: 'Atacante Dir.', x: 66, y: 21 }
            ],
            '3-1-2': [
                { role: 'GOL', label: 'Goleiro', x: 50, y: 88 },
                { role: 'ALA', label: 'Lateral Esq.', x: 20, y: 70 },
                { role: 'ZAG', label: 'Fixo', x: 50, y: 74 },
                { role: 'ALA', label: 'Lateral Dir.', x: 80, y: 70 },
                { role: 'VOL', label: 'Volante', x: 50, y: 49 },
                { role: 'ATA', label: 'Atacante Esq.', x: 33, y: 22 },
                { role: 'ATA', label: 'Atacante Dir.', x: 67, y: 22 }
            ]
        }
    },
    '5': {
        id: '5',
        label: 'Futsal',
        count: 5,
        defaultFormation: '1-2-1',
        formations: {
            '1-2-1': [
                { role: 'GOL', label: 'Goleiro', x: 50, y: 88 },
                { role: 'FIX', label: 'Fixo', x: 50, y: 69 },
                { role: 'ALA', label: 'Ala Esq.', x: 22, y: 47 },
                { role: 'ALA', label: 'Ala Dir.', x: 78, y: 47 },
                { role: 'PIV', label: 'Pivô', x: 50, y: 21 }
            ],
            '2-2': [
                { role: 'GOL', label: 'Goleiro', x: 50, y: 88 },
                { role: 'FIX', label: 'Fixo Esq.', x: 31, y: 66 },
                { role: 'FIX', label: 'Fixo Dir.', x: 69, y: 66 },
                { role: 'PIV', label: 'Atacante Esq.', x: 31, y: 29 },
                { role: 'PIV', label: 'Atacante Dir.', x: 69, y: 29 }
            ],
            '3-1': [
                { role: 'GOL', label: 'Goleiro', x: 50, y: 88 },
                { role: 'ALA', label: 'Ala Esq.', x: 20, y: 61 },
                { role: 'FIX', label: 'Fixo Central', x: 50, y: 67 },
                { role: 'ALA', label: 'Ala Dir.', x: 80, y: 61 },
                { role: 'PIV', label: 'Pivô', x: 50, y: 22 }
            ],
            '1-1-2': [
                { role: 'GOL', label: 'Goleiro', x: 50, y: 88 },
                { role: 'FIX', label: 'Fixo', x: 50, y: 72 },
                { role: 'MEI', label: 'Armador', x: 50, y: 50 },
                { role: 'ALA', label: 'Ala Esq.', x: 28, y: 24 },
                { role: 'ALA', label: 'Ala Dir.', x: 72, y: 24 }
            ]
        }
    }
};

export const JERSEY_THEMES = {
    emerald: {
        id: 'emerald',
        label: 'Verde',
        start: '#10b981',
        end: '#047857',
        border: '#ffffff',
        text: '#ffffff',
        collar: '#d1fae5',
        pattern: 'solid',
        stripeColor: '#059669'
    },
    crimson: {
        id: 'crimson',
        label: 'Rubro-Negro',
        start: '#dc2626',
        end: '#991b1b',
        border: '#fecaca',
        text: '#ffffff',
        collar: '#111827',
        pattern: 'hoops',
        stripeColor: '#111827'
    },
    royal: {
        id: 'royal',
        label: 'Azul',
        start: '#2563eb',
        end: '#1d4ed8',
        border: '#dbeafe',
        text: '#ffffff',
        collar: '#eff6ff',
        pattern: 'solid',
        stripeColor: '#1e40af'
    },
    gold: {
        id: 'gold',
        label: 'Amarelo',
        start: '#facc15',
        end: '#ca8a04',
        border: '#fef9c3',
        text: '#0f172a',
        collar: '#15803d',
        pattern: 'solid',
        stripeColor: '#eab308'
    },
    white: {
        id: 'white',
        label: 'Branco',
        start: '#f8fafc',
        end: '#cbd5e1',
        border: '#94a3b8',
        text: '#0f172a',
        collar: '#0f172a',
        pattern: 'sash',
        stripeColor: '#1e293b'
    },
    purple: {
        id: 'purple',
        label: 'Roxo',
        start: '#9333ea',
        end: '#6b21a8',
        border: '#e9d5ff',
        text: '#ffffff',
        collar: '#f3e8ff',
        pattern: 'solid',
        stripeColor: '#7e22ce'
    },
    bw: {
        id: 'bw',
        label: 'Alvinegro',
        start: '#f8fafc',
        end: '#e2e8f0',
        border: '#cbd5e1',
        text: '#fbbf24',
        collar: '#090d16',
        pattern: 'stripes',
        stripeColor: '#111827'
    },
    sky: {
        id: 'sky',
        label: 'Celeste',
        start: '#38bdf8',
        end: '#0284c7',
        border: '#e0f2fe',
        text: '#082f49',
        collar: '#ffffff',
        pattern: 'stripes',
        stripeColor: '#f8fafc'
    }
};

export const PITCH_SURFACES = {
    auto: { id: 'auto', label: 'Automático' },
    stadium: { id: 'stadium', label: 'Estádio' },
    society: { id: 'society', label: 'Society' },
    'futsal-blue': { id: 'futsal-blue', label: 'Quadra Azul' },
    'futsal-wood': { id: 'futsal-wood', label: 'Quadra Madeira' }
};

export const TEAM_CRESTS = {
    shield: { id: 'shield', label: 'Escudo', symbol: '🛡' },
    star: { id: 'star', label: 'Estrela', symbol: '★' },
    crown: { id: 'crown', label: 'Coroa', symbol: '♛' },
    bolt: { id: 'bolt', label: 'Raio', symbol: '⚡' },
    ball: { id: 'ball', label: 'Bola', symbol: '⚽' },
    flame: { id: 'flame', label: 'Fogo', symbol: '🔥' }
};

export const PLAYER_POSITIONS = ['GOL', 'ZAG', 'LAT', 'VOL', 'MEI', 'ATA'];

export function mapSlotRoleToPosition(role) {
    if (role === 'GOL') return 'GOL';
    if (role === 'ZAG' || role === 'FIX') return 'ZAG';
    if (role === 'LE' || role === 'LD' || role === 'ALA') return 'LAT';
    if (role === 'VOL') return 'VOL';
    if (role === 'MEI' || role === 'ME' || role === 'MD') return 'MEI';
    if (role === 'ATA' || role === 'PE' || role === 'PD' || role === 'PIV') return 'ATA';
    return 'MEI';
}
