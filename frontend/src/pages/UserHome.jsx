import { useWorkspace } from "../context/WorkspaceContext";
import { useAuth } from "../context/AuthContext";
import TaskBoard from "../components/tasks/TaskBoard";
import StaleTasks from "../components/tasks/StaleTasks";

const UserHome = () => {
    const { tasks } = useWorkspace();
    const { user } = useAuth();
    const myId = String(user?.id || user?._id || "");

    // Tasks assigned to me, plus tasks I created that nobody has picked up yet
    const myTasks = (tasks || []).filter((task) => {
        const assigneeId = task.assignedTo?.id;
        if (assigneeId) return String(assigneeId) === myId;
        return String(task.createdBy?.id || "") === myId;
    });

    return (
        <TaskBoard
            title="My Tasks"
            subtitle="Tasks assigned to you, plus unassigned tasks you created"
            tasks={myTasks}
            emptyText="Nothing on your plate. Create a task, or ask a teammate to assign one to you."
            banner={<StaleTasks tasks={myTasks} />}
        />
    );
};

export default UserHome;
