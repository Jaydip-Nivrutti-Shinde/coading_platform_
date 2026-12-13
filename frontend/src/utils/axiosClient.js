import axios from "axios"

const axiosClient =  axios.create({
    // Keep hosted requests pinned to the deployed API. A stale VITE_API_URL in
    // the static site's build environment can otherwise send auth to an old host.
    baseURL: 'https://coding-platform-backend-iezm.onrender.com',
    withCredentials: true,
    headers: {
        'Content-Type': 'application/json'
    }
});

axiosClient.interceptors.response.use(
    response => response,
    error => {
        const url = error.config?.url || '';
        if (error.response?.status === 401 && !/^\/user\/(check|login|register|logout)$/.test(url)) {
            window.dispatchEvent(new Event('arena:session-expired'));
        }
        return Promise.reject(error);
    },
);


export default axiosClient;

