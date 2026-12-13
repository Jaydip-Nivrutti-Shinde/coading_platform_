const axios = require("axios");

const LANGUAGE_IDS = {
    "c++": 54,
    "java": 62,
    "javascript": 63
};

const getLanguageById = (lang) => {
    if (!lang) return undefined;

    return LANGUAGE_IDS[typeof lang === 'string' ? lang.toLowerCase() : ''];
};


const submitBatch = async (submissions) => {
    if (!Array.isArray(submissions) || submissions.length === 0 || submissions.length > 100) {
        throw Object.assign(new Error('Judge batch must contain between 1 and 100 test cases'), { status: 400 });
    }

    const options = {
        method: "POST",
        timeout: 10000,
        url: "https://judge0-ce.p.rapidapi.com/submissions/batch",

        params: {
            base64_encoded: "false"
        },

        headers: {
            "x-rapidapi-key": process.env.JUDGE0_KEY,
            "x-rapidapi-host": "judge0-ce.p.rapidapi.com",
            "Content-Type": "application/json"
        },

        data: {
            submissions
        }
    };

    try {

        const response = await axios.request(options);

        return response.data;

    } catch (error) {

        // console.log("Judge0 Submit Error:");
//         console.log("Status:", error.response?.status);
        // console.log("Data:", error.response?.data);

        throw error;
    }
};


const waiting = (timer) => {
    return new Promise((resolve) => {
        setTimeout(resolve, timer);
    });
};


const submitToken = async (resultToken) => {

    if (!Array.isArray(resultToken) || resultToken.length === 0) {
        throw new Error("No Judge0 tokens received");
    }

    const options = {
        method: "GET",
        timeout: 15000,

        url: "https://judge0-ce.p.rapidapi.com/submissions/batch",

        params: {
            tokens: resultToken.join(","),
            base64_encoded: "false",
            fields: "*"
        },

        headers: {
            "x-rapidapi-key": process.env.JUDGE0_KEY,
            "x-rapidapi-host": "judge0-ce.p.rapidapi.com"
        }
    };


    const deadline = Date.now() + 45000;

    while (Date.now() < deadline) {

        try {

            const response = await axios.request({ ...options, timeout: Math.min(5000, deadline - Date.now()) });

            const submissions = response.data?.submissions || [];

            if (submissions.length !== resultToken.length) {
                throw Object.assign(new Error('Judge returned an incomplete result batch'), { status: 502 });
            }

            if (submissions.some((result) => !Number.isInteger(Number(result?.status_id)))) {
                throw Object.assign(new Error('Judge returned a malformed result'), { status: 502 });
            }

            const isResultObtained = submissions.length === resultToken.length && submissions.every(
                (result) => Number(result.status_id) > 2
            );

            if (isResultObtained) {
                return submissions;
            }

            await waiting(Math.min(1000, Math.max(0, deadline - Date.now())));

        } catch (error) {

            // console.log("Judge0 Result Error:");
            // console.log("Status:", error.response?.status);
            // console.log("Data:", error.response?.data);

            throw error;
        }
    }

    throw Object.assign(new Error('Code execution timed out while waiting for the judge.'), { status: 504 });
};


module.exports = {
    getLanguageById,
    submitBatch,
    submitToken
};
