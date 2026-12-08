import axiosClient from "./axiosClient";

export const getMeetings = (workspaceId) =>
    axiosClient.get(`/workspaces/${workspaceId}/meetings`);

export const getMeeting = (workspaceId, meetingId) =>
    axiosClient.get(`/workspaces/${workspaceId}/meetings/${meetingId}`);

export const createMeeting = (workspaceId, title, notes, series = "") =>
    axiosClient.post(`/workspaces/${workspaceId}/meetings`, { title, notes, series });

// Verdict for each repeating meeting. Owners, admins and managers only.
export const getMeetingSeries = (workspaceId) =>
    axiosClient.get(`/workspaces/${workspaceId}/meeting-series`);

export const updateMeetingSeries = (workspaceId, meetingId, series) =>
    axiosClient.patch(`/workspaces/${workspaceId}/meetings/${meetingId}`, { series });

export const deleteMeeting = (workspaceId, meetingId) =>
    axiosClient.delete(`/workspaces/${workspaceId}/meetings/${meetingId}`);
