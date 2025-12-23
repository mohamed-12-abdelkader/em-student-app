declare module 'socket.io-client/dist/socket.io.js' {
  import { ManagerOptions, SocketOptions, Socket } from 'socket.io-client';

  export default function io(
    uri?: string,
    opts?: Partial<ManagerOptions & SocketOptions>
  ): Socket;
}







