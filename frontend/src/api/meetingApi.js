import axiosClient from "./axiosClient";
import { localDay } from "./taskApi";

export const getMeetings = (workspaceId) =>
    axiosClient.get(`/workspaces/${workspaceId}/meetings`);

export const getMeeting = (workspaceId, meetingId) =>
    axiosClient.get(`/workspaces/${workspaceId}/meetings/${meetingId}`);

export const createMeeting = (workspaceId, title, notes, series = "", extra = {}) =>
    axiosClient.post(`/workspaces/${workspaceId}/meetings`, { title, notes, series, ...extra });

// The three AI helpers. Each falls back to a plain answer on the server when no AI key is set.
export const draftFollowUp = (workspaceId, meetingId) =>
    axiosClient.post(`/workspaces/${workspaceId}/meetings/${meetingId}/follow-up`, {}, { timeout: 60000 });

// Languages the notes and the report can be written in
export const TRANSLATE_TO = [
    ["english", "English"], ["hindi", "Hindi"], ["marathi", "Marathi"], ["gujarati", "Gujarati"], ["bengali", "Bengali"], ["punjabi", "Punjabi"],
    ["tamil", "Tamil"], ["telugu", "Telugu"], ["kannada", "Kannada"], ["malayalam", "Malayalam"], ["urdu", "Urdu"],
];

// Emails each person the open tasks they own from this meeting
export const emailRecap = (workspaceId, meetingId) =>
    axiosClient.post(`/workspaces/${workspaceId}/meetings/${meetingId}/email-recap`, {}, { timeout: 120000 });

// A fuller description of one meeting: what was discussed, who said what, what is still open
export const describeMeeting = (workspaceId, meetingId, language) =>
    axiosClient.post(`/workspaces/${workspaceId}/meetings/${meetingId}/report`, { language }, { timeout: 120000 });

export const getSeriesAdvice = (workspaceId, series) =>
    axiosClient.post(`/workspaces/${workspaceId}/meeting-series/advice`, { series }, { timeout: 60000 });

export const askWorkspace = (workspaceId, question) =>
    axiosClient.post(`/workspaces/${workspaceId}/ask`, { question, today: localDay() }, { timeout: 60000 });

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
