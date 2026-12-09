import axiosClient from "./axiosClient";

// The signed-in person's own calendar, read from a private iCal link they saved

export const getCalendar = () => axiosClient.get("/calendar", { timeout: 30000 });

export const connectCalendar = (url) => axiosClient.put("/calendar", { url }, { timeout: 30000 });

export const disconnectCalendar = () => axiosClient.delete("/calendar");
