import { Client } from '@stomp/stompjs';
import api, { API_ORIGIN } from '../api/client';

// Chat de groupe : temps réel par WebSocket/STOMP, historique et fichiers par REST (tout passe par la gateway).
const WS_URL = `${API_ORIGIN.replace(/^http/, 'ws')}/ws/chat`;

// channel : 'group' (entre étudiants) ou 'prof' (groupe ↔ professeur)
const suffix = (channel) => (channel === 'prof' ? '/prof' : '');
const restPath = (projectId, teamId, channel) => `/chat/projects/${projectId}/teams/${teamId}${suffix(channel)}`;
const getToken = () => localStorage.getItem('emsicollab_token');

const isExpired = (token) => {
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return payload.exp * 1000 <= Date.now();
  } catch {
    return true;
  }
};

/** Les 50 derniers messages (du plus ancien au plus récent). */
export const fetchHistory = async (projectId, teamId, channel) =>
  (await api.get(`${restPath(projectId, teamId, channel)}/messages`, { params: { limit: 50 } })).data;

/** Modifier / supprimer un de mes messages (le serveur diffuse la nouvelle version à tous). */
export const editMessage = async (projectId, teamId, channel, id, content) =>
  (await api.put(`${restPath(projectId, teamId, channel)}/messages/${id}`, { content })).data;
export const deleteMessage = async (projectId, teamId, channel, id) =>
  (await api.delete(`${restPath(projectId, teamId, channel)}/messages/${id}`)).data;

/** Envoi d'un fichier PDF / Word (le serveur le diffuse ensuite à tout le groupe). */
export const sendAttachment = async (projectId, teamId, file, text, channel) => {
  const form = new FormData();
  form.append('file', file);
  if (text) form.append('text', text);
  const res = await api.post(`${restPath(projectId, teamId, channel)}/attachments`, form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return res.data;
};

/** Téléchargement protégé par JWT (un simple <a href> n'enverrait pas le jeton). */
export const downloadAttachment = async ({ url, name }) => {
  const res = await api.get(`${API_ORIGIN}${url}`, { responseType: 'blob' });
  const href = URL.createObjectURL(res.data);
  const link = document.createElement('a');
  link.href = href;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
};

/**
 * Ouvre la connexion WebSocket d'un groupe.
 *  - onMessage(message) : message diffusé au groupe
 *  - onError(texte)     : erreur à afficher
 *  - onStatus(bool)     : connecté / déconnecté (à chaque (re)connexion, rechargez l'historique)
 * Retourne { send(content), disconnect() }.
 */
export const connectChat = ({ projectId, teamId, channel, onMessage, onTyping, onError, onStatus }) => {
  const destination = `projects/${projectId}/teams/${teamId}${suffix(channel)}`;

  const client = new Client({
    brokerURL: WS_URL,
    reconnectDelay: 5000,
    heartbeatIncoming: 10000,
    heartbeatOutgoing: 10000,
  });

  // Appelé avant chaque (re)connexion : on relit le jeton, et on arrête s'il est expiré.
  client.beforeConnect = async () => {
    const token = getToken();
    if (!token || isExpired(token)) {
      onError?.('Session expirée. Reconnectez-vous.');
      await client.deactivate();
      return;
    }
    client.connectHeaders = { Authorization: `Bearer ${token}` };
  };

  client.onConnect = () => {
    client.subscribe(`/topic/${destination}`, (frame) => onMessage?.(JSON.parse(frame.body)));
    client.subscribe(`/topic/${destination}/typing`, (frame) => onTyping?.(JSON.parse(frame.body)));
    client.subscribe('/user/queue/errors', (frame) => onError?.(JSON.parse(frame.body).message));
    onStatus?.(true);
  };
  client.onWebSocketClose = () => onStatus?.(false);
  client.onStompError = () => onError?.('Connexion au chat refusée par le serveur.');

  client.activate();

  return {
    /** Envoie un texte ; bascule sur REST si le WebSocket est coupé. */
    async send(content) {
      const token = getToken();
      if (client.connected && token && !isExpired(token)) {
        client.publish({ destination: `/app/${destination}/send`, body: JSON.stringify({ content }) });
        return null;
      }
      // REST : un jeton expiré donne 401 et renvoie à la page de connexion (api/client.js)
      return (await api.post(`${restPath(projectId, teamId, channel)}/messages`, { content })).data;
    },
    /** Signale au groupe que je commence / j'arrête d'écrire. */
    typing(typing) {
      const token = getToken();
      if (client.connected && token && !isExpired(token)) {
        client.publish({ destination: `/app/${destination}/typing`, body: JSON.stringify({ typing }) });
      }
    },
    disconnect: () => client.deactivate(),
  };
};
