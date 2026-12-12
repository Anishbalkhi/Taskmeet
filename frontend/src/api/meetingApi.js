import axiosClient from "./axiosClient";

export const getMeetings = (workspaceId) =>
    axiosClient.get(`/workspaces/${workspaceId}/meetings`);

export const getMeeting = (workspaceId, meetingId) =>
    axiosClient.get(`/workspaces/${workspaceId}/meetings/${meetingId}`);

export const createMeeting = (workspaceId, title, notes, series = "", extra = {}) =>
    axiosClient.post(`/workspaces/${workspaceId}/meetings`, { title, notes, series, ...extra });

// The three AI helpers. Each falls back to a plain answer on the server when no AI key is set.
export const draftFollowUp = (workspaceId, meetingId) =>
    axiosClient.post(`/workspaces/${workspaceId}/meetings/${meetingId}/follow-up`, {}, { timeout: 60000 });

// A fuller description of one meeting: what was discussed, who said what, what is still open
export const describeMeeting = (workspaceId, meetingId, language) =>
    axiosClient.post(`/workspaces/${workspaceId}/meetings/${meetingId}/report`, { language }, { timeout: 120000 });

export const getSeriesAdvice = (workspaceId, series) =>
    axiosClient.post(`/workspaces/${workspaceId}/meeting-series/advice`, { series }, { timeout: 60000 });

export const askWorkspace = (workspaceId, question) =>
    axiosClient.post(`/workspaces/${workspaceId}/ask`, { question }, { timeout: 60000 });

// Verdict for each repeating meeting. Owners, admins and managers only.
export const getMeetingSeries = (workspaceId) =>
    axiosClient.get(`/workspaces/${workspaceId}/meeting-series`);

export const updateMeetingSeries = (workspaceId, meetingId, series) =>
    axiosClient.patch(`/workspaces/${workspaceId}/meetings/${meetingId}`, { series });

// Removes only the notes text. The meeting, its summary and its tasks stay.
export const deleteMeetingNotes = (workspaceId, meetingId) =>
    axiosClient.delete(`/workspaces/${workspaceId}/meetings/${meetingId}/notes`);

export const deleteMeeting = (workspaceId, meetingId) =>
    axiosClient.delete(`/workspaces/${workspaceId}/meetings/${meetingId}`);
