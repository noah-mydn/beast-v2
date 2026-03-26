import axios from 'axios';

const api = axios.create({ baseURL: '/api' });

api.interceptors.request.use((config) => {
  const user = JSON.parse(localStorage.getItem('beast_user') || 'null');
  if (user?.token) config.headers.Authorization = `Bearer ${user.token}`;
  return config;
});

export const apiRegister       = (data)      => api.post('/auth/register', data);
export const apiLogin          = (data)      => api.post('/auth/login', data);
export const apiUpdatePublicKey= (pk)        => api.patch('/auth/public-key', { publicKey: pk });

export const apiGetUsers       = ()          => api.get('/users');
export const apiGetUser        = (id)        => api.get(`/users/${id}`);

export const apiGetDMs         = (userId)    => api.get(`/messages/dm/${userId}`);
export const apiSendDM         = (data)      => api.post('/messages/dm', data);
export const apiReactDM        = (msgId, emoji) => api.patch(`/messages/${msgId}/reaction`, { emoji });

export const apiGetGroups         = ()       => api.get('/groups');
export const apiCreateGroup       = (data)   => api.post('/groups', data);
export const apiGetGroup          = (id)     => api.get(`/groups/${id}`);
export const apiGetGroupMessages  = (id)     => api.get(`/groups/${id}/messages`);
export const apiSendGroupMessage  = (data)   => api.post('/groups/message', data);
export const apiAddMembers        = (id, memberIds) => api.patch(`/groups/${id}/members`, { memberIds });
export const apiLeaveGroup        = (id)     => api.post(`/groups/${id}/leave`);
export const apiDeleteGroup       = (id)     => api.delete(`/groups/${id}`);
export const apiClearGroupMessages= (id)     => api.delete(`/groups/${id}/messages`);
export const apiReactGroup        = (msgId, emoji) => api.patch(`/groups/messages/${msgId}/reaction`, { emoji });

export const apiUploadFile = (file) => {
  const formData = new FormData();
  formData.append('file', file);
  return api.post('/upload', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
};

export default api;
