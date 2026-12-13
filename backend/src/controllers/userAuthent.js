const User = require('../models/user');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const validator = require('validator');
const redisClient = require('../config/redis');

const duplicateMessage = 'An account with this email or username already exists. Please log in.';
const sendError = (res, status, message) => res.status(status).json({ message });
const safeUser = (user) => ({
    _id: user._id,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    role: user.role,
});

function issueToken(user, res) {
    if (!process.env.JWT_KEY)
        throw Object.assign(new Error('Authentication is not configured.'), { status: 503 });
    const token = jwt.sign({ _id: user._id }, process.env.JWT_KEY, { expiresIn: '1h' });
    res.cookie('token', token, {
        maxAge: 60 * 60 * 1000,
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
        path: '/',
    });
}

function registrationFields(body) {
    const firstName = typeof body?.firstName === 'string' ? body.firstName.trim() : '';
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = body?.password;
    if (firstName.length < 3 || firstName.length > 20)
        throw Object.assign(new Error('First name must be between 3 and 20 characters.'), { status: 400 });
    if (!validator.isEmail(email))
        throw Object.assign(new Error('Enter a valid email address.'), { status: 400 });
    if (typeof password !== 'string' || !validator.isStrongPassword(password))
        throw Object.assign(new Error('Password must include at least 8 characters, an uppercase letter, a lowercase letter, a number, and a symbol.'), { status: 400 });
    if (password.length > 128)
        throw Object.assign(new Error('Password must be 128 characters or fewer.'), { status: 400 });
    return { firstName, email, password };
}

async function createAccount(body, role) {
    const { firstName, email, password } = registrationFields(body);
    if (await User.exists({ email }))
        throw Object.assign(new Error(duplicateMessage), { status: 409 });
    const hashedPassword = await bcrypt.hash(password, 12);
    return User.create({ firstName, email, role, password: hashedPassword });
}

const register = async (req, res) => {
    try {
        if (!process.env.JWT_KEY) return sendError(res, 503, 'Authentication is not configured.');
        const user = await createAccount(req.body, 'user');
        issueToken(user, res);
        return res.status(201).json({ message: 'User created successfully', user: safeUser(user) });
    } catch (error) {
        if (error.code === 11000) return sendError(res, 409, duplicateMessage);
        if (error.status) return sendError(res, error.status, error.message);
        if (error.name === 'ValidationError') return sendError(res, 400, error.message);
        return sendError(res, 500, 'Registration could not be completed. Please try again.');
    }
};

const login = async (req, res) => {
    try {
        const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
        const password = req.body?.password;
        if (!email || typeof password !== 'string')
            return sendError(res, 400, 'Email and password are required.');
        const user = await User.findOne({ email });
        if (!user || !(await bcrypt.compare(password, user.password)))
            return sendError(res, 401, 'Invalid email or password.');
        issueToken(user, res);
        return res.status(200).json({ message: 'User logged in successfully', user: safeUser(user) });
    } catch (error) {
        return sendError(res, error.status || 500, error.status ? error.message : 'Login could not be completed. Please try again.');
    }
};

const logout = async (req, res) => {
    const token = req.cookies?.token;
    try {
        if (token) {
            const payload = jwt.decode(token);
            const remainingSeconds = payload?.exp ? payload.exp - Math.floor(Date.now() / 1000) : 0;
            if (remainingSeconds > 0) {
                if (!redisClient.isReady)
                    return sendError(res, 503, 'Session service is unavailable. Please try again.');
                await redisClient.set(`token:${token}`, 'Blocked', { EX: remainingSeconds });
            }
        }
        res.clearCookie('token', {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'strict',
            path: '/',
        });
        return res.status(200).json({ message: 'Logged out successfully' });
    } catch {
        return sendError(res, 503, 'Logout could not be completed. Please try again.');
    }
};

const adminRegister = async (req, res) => {
    try {
        if (!process.env.JWT_KEY) return sendError(res, 503, 'Authentication is not configured.');
        const user = await createAccount(req.body, 'admin');
        issueToken(user, res);
        return res.status(201).json({ message: 'Administrator created successfully', user: safeUser(user) });
    } catch (error) {
        if (error.code === 11000) return sendError(res, 409, duplicateMessage);
        if (error.status) return sendError(res, error.status, error.message);
        if (error.name === 'ValidationError') return sendError(res, 400, error.message);
        return sendError(res, 500, 'Administrator account could not be created. Please try again.');
    }
};

const deleteProfile = async (req, res) => {
    try {
        await User.findByIdAndDelete(req.user._id);
        res.clearCookie('token', {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'strict',
            path: '/',
        });
        return res.status(200).json({ message: 'Account deleted successfully' });
    } catch {
        return sendError(res, 500, 'Account could not be deleted. Please try again.');
    }
};

module.exports = { register, login, logout, adminRegister, deleteProfile, registrationFields };
