import axios from 'axios';
import { API_ORIGIN, getToken } from './config';
import { forgetAccount, wipeSession } from './accounts';

const api = axios.create({
    // baseURL: 'http://127.0.0.1:8000/api/',
    baseURL: `${API_ORIGIN}/api/`,
    timeout: 30000,          // a request that never answers must not hang a screen (or pile up behind the next poll)
});

api.interceptors.request.use(
    (config) => {
        const token = localStorage.getItem('token');
        if (token) {
            config.headers.Authorization = `Token ${token}`;
        }
        // photos, videos and voice notes can take longer on a slow connection
        if (typeof FormData !== 'undefined' && config.data instanceof FormData && config.timeout === 30000) config.timeout = 180000;
        return config;
    },
    (error) => {
        return Promise.reject(error);
    }
);

api.interceptors.response.use(
    (response) => {
        return response;
    },
    (error) => {
        if (error.response && error.response.status === 401) {
            console.error("Unauthorized! Redirecting to login...");
            forgetAccount(getToken());      // only THIS login is dead; the other accounts on the phone stay
            wipeSession();
            window.location.href = '/';
        }
        return Promise.reject(error);
    }
);

export default api;