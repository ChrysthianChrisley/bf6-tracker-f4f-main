import * as _cluster from 'cluster';
import { Injectable } from '@nestjs/common';

const numCPUs = Number(process.env.WEB_CONCURRENCY) || 1;
const cluster = _cluster as unknown as _cluster.Cluster; // typings fix

@Injectable()
export class AppClusterService {
  // eslint-disable-next-line @typescript-eslint/ban-types
  static clusterize(callback: Function): void {
    if (cluster.isPrimary) {
      console.log(`Master server started on ${process.pid}`);
      for (let i = 0; i < numCPUs; i++) {
        cluster.fork();
      }
      cluster.on('exit', (worker, code, signal) => {
        console.log(`Worker ${worker.process.pid} died. Restarting
        Code: ${code}
        Signal: ${signal}`);

        cluster.fork();
      });
    } else {
      console.log(`Cluster server started on ${process.pid}`);
      callback();
    }
  }
}
