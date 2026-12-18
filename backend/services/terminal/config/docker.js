import Docker from "dockerode";

// Uses DOCKER_HOST if it's set, otherwise the platform default:
// the named pipe on Windows (Docker Desktop) or /var/run/docker.sock on Linux/macOS
const docker = new Docker();

export default docker;
