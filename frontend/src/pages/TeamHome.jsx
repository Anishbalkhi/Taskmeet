import { useWorkspace } from "../context/WorkspaceContext";
import TaskBoard from "../components/tasks/TaskBoard";

const TeamHome = () => {
    const { currentWorkspace, tasks } = useWorkspace();

    return (
        <TaskBoard
            title="Team Tasks"
            subtitle={currentWorkspace ? `Everything happening in ${currentWorkspace.name}` : "Everything happening in your workspace"}
            tasks={tasks || []}
            showAssignee
            emptyText="This workspace has no tasks yet. Create the first one for your team."
        />
    );
};

export default TeamHome;
