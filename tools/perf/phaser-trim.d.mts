/** Phaser 4 trims for the production build. */
export function narrowRendererRequires(code: string): string;
export const MATH_NARROWING: Record<string, [string, string]>;
export function narrowMathRequires(code: string, id: string): string;
export const LEFT_OUT_RENDER_NODES: RegExp;
export function leaveOutRenderNodes(code: string, id: string): string;
export function trimPhaser(code: string, id: string): string;
