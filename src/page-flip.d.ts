declare module 'page-flip' {
  export class PageFlip {
    constructor(element: HTMLElement, settings?: Record<string, any>);
    loadFromHTML(items: HTMLElement[] | NodeListOf<HTMLElement>): void;
    on(eventName: string, callback: (event: any) => void): void;
    flipNext(corner?: string): void;
    flipPrev(corner?: string): void;
    destroy(): void;
  }
}
