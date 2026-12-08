import axiosClient from "./axiosClient";

export const getAllWorkspaces = () => 
    axiosClient.get("/workspaces");

export const createWorkspace = (data) => 
    axiosClient.post("/workspaces", data);

export const getWorkspaceMembers = (workspaceId) => 
    axiosClient.get(`/workspaces/${workspaceId}/members`);

export const inviteMember = (workspaceId, email, role = "member") => 
    axiosClient.post(`/workspaces/${workspaceId}/invite`, { email, role });

export const removeMember = (workspaceId, memberId) =>
    axiosClient.delete(`/workspaces/${workspaceId}/members/${memberId}`);

export const updateWorkspace = (workspaceId, data) =>
    axiosClient.patch(`/workspaces/${workspaceId}`, data);

export const deleteWorkspace = (workspaceId) =>
    axiosClient.delete(`/workspaces/${workspaceId}`);
