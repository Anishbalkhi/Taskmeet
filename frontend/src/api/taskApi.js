import axiosClient from "./axiosClient";

// The calendar day where the person is, so "overdue" and "today" mean their day and not the server's
export const localDay = () => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};

export const getTasks = (workspaceId) => 
    axiosClient.get(`/workspaces/${workspaceId}/tasks`, { params: { today: localDay() } });

export const getUserTasks = () => 
    axiosClient.get("/tasks");

export const createTask = (workspaceId, data) => 
    axiosClient.post(`/workspaces/${workspaceId}/tasks`, data);

export const updateTask = (taskId, data) =>
    axiosClient.put(`/tasks/${taskId}`, data);

export const updateTaskStatus = (taskId, status) => 
    axiosClient.patch(`/tasks/${taskId}/status`, { status });

export const deleteTask = (taskId) =>
    axiosClient.delete(`/tasks/${taskId}`);

// "Still working on it": stops an open task being asked about for a week
export const confirmTaskOpen = (taskId) =>
    axiosClient.patch(`/tasks/${taskId}/check`);

export const MAX_RECORDING_MB = 14;

const RECORDING_TYPES = { mp3: "audio/mpeg", m4a: "audio/mp4", mp4: "audio/mp4", wav: "audio/wav", ogg: "audio/ogg", oga: "audio/ogg", webm: "audio/webm", aac: "audio/aac", flac: "audio/flac" };

// The type to send a recording as, or "" when it is not a kind the server can read
export const recordingType = (file) => {
    const extension = (file.name.split(".").pop() || "").toLowerCase();
    if (RECORDING_TYPES[extension]) return RECORDING_TYPES[extension];
    const known = Object.values(RECORDING_TYPES);
    return known.includes(file.type) ? file.type : "";
};

// Sends the recording file itself and gets its transcript back. Slow for long recordings.
export const transcribeRecording = (workspaceId, file, type, language = "spoken") =>
    axiosClient.post(`/workspaces/${workspaceId}/meeting-notes/transcribe`, file, { headers: { "Content-Type": type, "X-Notes-Language": language }, timeout: 200000 });

// One part of a live meeting (about a minute of sound). Comes back empty when nobody spoke.
export const transcribeLiveChunk = (workspaceId, blob) => {
    const kind = (blob.type || "").split(";")[0];
    const type = ["audio/webm", "audio/mp4", "audio/ogg"].includes(kind) ? kind : "audio/webm";
    return axiosClient.post(`/workspaces/${workspaceId}/meeting-notes/live-part`, blob, { headers: { "Content-Type": type }, timeout: 120000 });
};

// Reading notes with AI can take a while, so this call gets a longer timeout than the default
export const extractMeetingTasks = (workspaceId, notes, today) =>
    axiosClient.post(`/workspaces/${workspaceId}/meeting-notes/extract`, { notes, today }, { timeout: 90000 });
