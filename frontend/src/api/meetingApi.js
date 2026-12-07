import axiosClient from "./axiosClient";

export const getMeetings = (workspaceId) =>
    axiosClient.get(`/workspaces/${workspaceId}/meetings`);

export const getMeeting = (workspaceId, meetingId) =>
    axiosClient.get(`/workspaces/${workspaceId}/meetings/${meetingId}`);

export const createMeeting = (workspaceId, title, notes) =>
    axiosClient.post(`/workspaces/${workspaceId}/meetings`, { title, notes });

export const deleteMeeting = (workspaceId, meetingId) =>
    axiosClient.delete(`/workspaces/${workspaceId}/meetings/${meetingId}`);
