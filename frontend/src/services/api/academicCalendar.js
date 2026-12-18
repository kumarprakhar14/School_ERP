import api from '../../lib/api';

const academicCalendarApi = {
  getTodayStatus: async () => {
    const response = await api.get('/academic-calendar/today');
    return response.data;
  },
  
  getStatusForDate: async (date) => {
    const response = await api.get(`/academic-calendar/status?date=${encodeURIComponent(date)}`);
    return response.data;
  },

  listOverrides: async (filters = {}) => {
    const params = new URLSearchParams();
    Object.entries(filters || {}).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        params.append(key, String(value));
      }
    });
    const query = params.toString();
    const response = await api.get(`/academic-calendar${query ? `?${query}` : ''}`);
    return response.data;
  },

  createOverride: async (data) => {
    const response = await api.post('/academic-calendar', data);
    return response.data;
  },

  updateOverride: async (id, data) => {
    const response = await api.put(`/academic-calendar/${id}`, data);
    return response.data;
  },

  deleteOverride: async (id) => {
    const response = await api.delete(`/academic-calendar/${id}`);
    return response.data;
  }
};

export default academicCalendarApi;
