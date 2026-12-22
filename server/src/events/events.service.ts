import { Injectable, MessageEvent } from '@nestjs/common';
import { Observable, Subject, merge, interval, map, finalize } from 'rxjs';

@Injectable()
export class EventsService {
  private readonly userStreams = new Map<string, Set<Subject<MessageEvent>>>();

  subscribe(userId: string): Observable<MessageEvent> {
    const subject = new Subject<MessageEvent>();
    let set = this.userStreams.get(userId);
    if (!set) {
      set = new Set();
      this.userStreams.set(userId, set);
    }
    set.add(subject);

    const ready$ = new Observable<MessageEvent>((subscriber) => {
      subscriber.next({ type: 'ready', data: { ok: true } });
      subscriber.complete();
    });

    const heartbeat$ = interval(25000).pipe(
      map((): MessageEvent => ({ type: 'ping', data: { ts: Date.now() } })),
    );

    return merge(ready$, subject.asObservable(), heartbeat$).pipe(
      finalize(() => {
        const current = this.userStreams.get(userId);
        if (current) {
          current.delete(subject);
          if (current.size === 0) {
            this.userStreams.delete(userId);
          }
        }
        subject.complete();
      }),
    );
  }

  emitToUser(userId: string, event: string, data: unknown): void {
    const set = this.userStreams.get(userId);
    if (!set || set.size === 0) return;

    const payload: MessageEvent = {
      type: event,
      data: data as object,
    };

    for (const subject of set) {
      try {
        subject.next(payload);
      } catch {
        set.delete(subject);
      }
    }
  }
}
