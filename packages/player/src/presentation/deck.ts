import type { ModelView } from '@heron/models/elements';

/** Everything the slide window and the presenter window share. */
export type DeckState = {
  /** Grows with every change; the window with the higher number is right. */
  revision: number;
  slide: number;
  black: boolean;
  /** Ids of the questions whose answer is shown. */
  revealed: string[];
  /** Changed models: block id → state. */
  models: Record<string, ModelView>;
  /** The teacher may also change the parameters that the lesson locks. */
  unlocked: boolean;
  startedAt: number;
};

type Message = { type: 'hello' } | { type: 'state'; state: DeckState };
export type Link = { send: (message: Message) => void; close: () => void };
export type OpenLink = (name: string, receive: (message: Message) => void) => Link;

/** Connects windows of the same file; `storage` events are used where channels are missing. */
export const openLink: OpenLink = (name, receive) => {
  if (typeof BroadcastChannel !== 'undefined') {
    const channel = new BroadcastChannel(name);
    channel.onmessage = (event) => receive(event.data as Message);
    return { send: (message) => channel.postMessage(message), close: () => channel.close() };
  }
  const listener = (event: StorageEvent) => {
    if (event.key === name && event.newValue) receive(JSON.parse(event.newValue).message);
  };
  window.addEventListener('storage', listener);
  return {
    send: (message) => {
      try {
        // The time makes repeated messages different, otherwise no event would be sent.
        localStorage.setItem(name, JSON.stringify({ message, at: performance.now() }));
      } catch {
        // Without storage the slides still work, only the second window does not follow.
      }
    },
    close: () => window.removeEventListener('storage', listener),
  };
};

/** Shared state of one presentation, kept equal in all its windows. */
export class Deck {
  state: DeckState;
  private readonly slideCount: number;
  private readonly onChange: () => void;
  private readonly link: Link;

  /** A presenter window starts with revision 0 and takes over whatever the slides show. */
  constructor(options: {
    lessonId: string;
    slideCount: number;
    slide: number;
    follower: boolean;
    onChange: () => void;
    open?: OpenLink;
  }) {
    this.slideCount = options.slideCount;
    this.onChange = options.onChange;
    this.state = {
      revision: options.follower ? 0 : 1,
      slide: options.slide,
      black: false,
      revealed: [],
      models: {},
      unlocked: false,
      startedAt: Date.now(),
    };
    this.link = (options.open ?? openLink)(`heron:deck:${options.lessonId}`, (message) =>
      this.receive(message),
    );
    // Other windows answer with their state, so reloading one of them loses nothing.
    this.link.send({ type: 'hello' });
    if (!options.follower) this.share();
  }

  get connected(): boolean {
    return this.state.revision > 0;
  }

  update(change: Partial<Omit<DeckState, 'revision'>>): void {
    this.state = { ...this.state, ...change, revision: this.state.revision + 1 };
    this.share();
    this.onChange();
  }

  /** Turning a slide also ends the black screen: the class must see the new slide. */
  go(slide: number): void {
    const target = Math.min(this.slideCount - 1, Math.max(0, slide));
    if (target !== this.state.slide || this.state.black)
      this.update({ slide: target, black: false });
  }

  close(): void {
    this.link.close();
  }

  private share(): void {
    this.link.send({ type: 'state', state: this.state });
  }

  private receive(message: Message): void {
    if (message.type === 'hello') {
      if (this.connected) this.share();
    } else if (message.state.revision > this.state.revision) {
      const slide = Math.min(this.slideCount - 1, Math.max(0, message.state.slide));
      this.state = { ...message.state, slide };
      this.onChange();
    }
  }
}
