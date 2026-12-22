import { Client } from '@stomp/stompjs';
import api, { API_ORIGIN } from '../api/client';

// Chat temps réel par WebSocket/STOMP, historique, fichiers et diffusion par REST (tout passe par la gateway).
const WS_URL = `${API_ORIGIN.replace(/^http/, 'ws')}/ws/chat`;

const isProfChannel = (channel) => channel === 'PROF_TEAM';
const isDirectChannel = (channel) => channel === 'DIRECT';
const restPath = (projectId, teamId, channel = 'TEAM') => {
  if (isDirectChannel(channel)) return `/chat/direct/${projectId}/students/${teamId}`;
  return `/chat/projects/${projectId}/teams/${teamId}${isProfChannel(channel) ? '/prof' : ''}`;
};
const topicBase = (projectId, teamId, channel = 'TEAM') => {
  if (isDirectChannel(channel)) return `direct/${projectId}/${teamId}`;
  return `projects/${projectId}/teams/${teamId}${isProfChannel(channel) ? '/prof' : ''}`;
};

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
export const fetchHistory = async (projectId, teamId, channel = 'TEAM', limit = 50) =>
  (await api.get(`${restPath(projectId, teamId, channel)}/messages`, { params: { limit } })).data;

/** Envoi d'un message texte en REST. */
export const sendTextMessage = async (projectId, teamId, content, { channel = 'TEAM', messageType = 'MESSAGE', title = '' } = {}) =>
  (await api.post(`${restPath(projectId, teamId, channel)}/messages`, { content, messageType, title: title || undefined })).data;

/** Modifier / supprimer un de mes messages de la discussion Prof ↔ Équipe. */
export const editProfMessage = async (projectId, teamId, id, content) =>
  (await api.put(`${restPath(projectId, teamId, 'PROF_TEAM')}/messages/${id}`, { content })).data;
export const deleteProfMessage = async (projectId, teamId, id) =>
  (await api.delete(`${restPath(projectId, teamId, 'PROF_TEAM')}/messages/${id}`)).data;

/** Envoi d'un fichier PDF / Word / PowerPoint (le serveur le diffuse ensuite à tout le canal). */
export const sendAttachment = async (projectId, teamId, file, text, { channel = 'TEAM', messageType = 'MESSAGE', title = '' } = {}) => {
  const form = new FormData();
  form.append('file', file);
  if (text) form.append('text', text);
  if (title) form.append('title', title);
  if (messageType) form.append('messageType', messageType);
  const res = await api.post(`${restPath(projectId, teamId, channel)}/attachments`, form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return res.data;
};

/** Diffusion multiple du professeur vers des équipes et/ou tous ses étudiants (texte). */
export const broadcastMessage = async ({ targets = [], studentIds = [], content, title = '', messageType = 'ANNOUNCEMENT' }) =>
  (await api.post('/chat/broadcast', { targets, studentIds, content, title: title || undefined, messageType })).data;

/** Diffusion multiple du professeur avec fichier PDF / Word / PowerPoint. */
export const broadcastAttachment = async ({ targets = [], studentIds = [], file, text = '', title = '', messageType = 'COURSE_NOTE' }) => {
  const form = new FormData();
  if (targets.length) form.append('targets', JSON.stringify(targets));
  if (studentIds.length) form.append('studentIds', JSON.stringify(studentIds));
  if (file) form.append('file', file);
  if (text) form.append('text', text);
  if (title) form.append('title', title);
  if (messageType) form.append('messageType', messageType);
  const res = await api.post('/chat/broadcast/attachments', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return res.data;
};

/** Résumé des discussions DIRECT (professeur <-> étudiants). */
export const fetchDirectSummaries = async () => (await api.get('/chat/direct/summary')).data;

/** Résumé des discussions Prof↔Équipe (dernier message + nombre de messages) pour la boîte de réception professeur. */
export const fetchConversationsSummary = async (projectIds) => {
  if (!projectIds?.length) return [];
  return (await api.post('/chat/conversations/summary', { projectIds })).data;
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
 * Ouvre la connexion WebSocket d'un canal (TEAM ou PROF_TEAM).
 *  - onMessage(message) : message diffusé au canal
 *  - onTyping(event)    : indicateur de frappe
 *  - onError(texte)     : erreur à afficher
 *  - onStatus(bool)     : connecté / déconnecté
 * Retourne { send(content, meta), typing(bool), disconnect() }.
 */
export const connectChat = ({ projectId, teamId, channel = 'TEAM', onMessage, onTyping, onError, onStatus }) => {
  const destination = topicBase(projectId, teamId, channel);

  const client = new Client({
    brokerURL: WS_URL,
    reconnectDelay: 5000,
    heartbeatIncoming: 10000,
    heartbeatOutgoing: 10000,
  });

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
    async send(content, meta = {}) {
      const { messageType = 'MESSAGE', title = '' } = meta;
      const token = getToken();
      if (client.connected && token && !isExpired(token)) {
        client.publish({
          destination: `/app/${destination}/send`,
          body: JSON.stringify({ content, messageType, title: title || undefined }),
        });
        return null;
      }
      return sendTextMessage(projectId, teamId, content, { channel, messageType, title });
    },
    typing(typing) {
      const token = getToken();
      if (client.connected && token && !isExpired(token)) {
        client.publish({ destination: `/app/${destination}/typing`, body: JSON.stringify({ typing }) });
      }
    },
    disconnect: () => client.deactivate(),
  };
};
