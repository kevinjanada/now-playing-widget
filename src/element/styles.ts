export const STYLES = `
:host{--_bg:var(--np-bg,#fff);--_bg2:var(--np-bg-alt,#f4f4f5);--_fg:var(--np-fg,#18181b);--_mu:var(--np-muted,#71717a);--_ac:var(--np-accent,#2563eb);--_bd:var(--np-border,#e4e4e7);--_bw:var(--np-border-width,1px);--_r:var(--np-radius,12px);--_sh:var(--np-shadow,0 4px 16px rgba(0,0,0,.12));--_f:var(--np-font,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif);--_fd:var(--np-font-display,var(--_f));--_z:var(--np-z,2147483000);--_in:var(--np-inset,20px);display:contents;font-family:var(--_f);color:var(--_fg)}
@media (prefers-color-scheme:dark){:host{--_bg:var(--np-bg,#18181b);--_bg2:var(--np-bg-alt,#27272a);--_fg:var(--np-fg,#fafafa);--_mu:var(--np-muted,#a1a1aa);--_ac:var(--np-accent,#60a5fa);--_bd:var(--np-border,#3f3f46)}}
*{box-sizing:border-box}
.sr{position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.root{position:fixed;z-index:var(--_z);bottom:var(--_in);right:var(--_in);max-width:calc(100vw - 2*var(--_in));font-family:var(--_f);color:var(--_fg)}
.pos-bottom-left{right:auto;left:var(--_in)}
.pos-inline{position:static;max-width:100%;display:inline-block}
.trigger{display:flex;align-items:center;gap:10px;margin:0;color:var(--_fg);background:var(--_bg);border:var(--_bw) solid var(--_bd);box-shadow:var(--_sh);text-decoration:none;font:inherit;font-size:13px;line-height:1.3;text-align:left;max-width:100%;min-width:0;cursor:pointer}
.trigger:focus-visible,.sheet :focus-visible{outline:2px solid var(--_ac);outline-offset:2px}
.art{flex:none;display:grid;place-items:center;overflow:hidden;background:var(--_ac);color:var(--_bg);border-radius:calc(var(--_r)/2)}
.art img{width:100%;height:100%;object-fit:cover;display:block}
.idle .art{filter:grayscale(1)}
.title{font-family:var(--_fd);font-weight:600}
.artist,.status,.album,.ago,.meta{color:var(--_mu)}
.title,.artist,.meta,.text{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.text .title,.text .artist{overflow:visible}
.ago{flex:none;white-space:nowrap}
.eq{display:inline-flex;gap:2px;align-items:flex-end;height:12px;flex:none}
.eq i{width:3px;height:12px;background:var(--_ac);transform-origin:bottom;animation:np-eq .9s ease-in-out infinite}
.eq i:nth-child(2){animation-delay:.2s}.eq i:nth-child(3){animation-delay:.4s}
@keyframes np-eq{0%,100%{transform:scaleY(.25)}50%{transform:scaleY(1)}}
.v-pill{border-radius:999px;padding:5px 14px 5px 5px;max-width:360px}
.v-pill .art{width:26px;height:26px;border-radius:50%;font-size:12px}
.v-card{width:320px;padding:12px;gap:14px;background:var(--_bg2);border-radius:var(--_r)}
.v-card .art{width:64px;height:64px;font-size:24px}
.v-card .body{display:flex;flex-direction:column;gap:2px;min-width:0}
.v-card .status{display:flex;gap:8px;align-items:center;font-size:11px;letter-spacing:.08em;text-transform:uppercase}
.v-card .title{font-size:17px}
.v-line{padding:8px 12px;gap:8px;border-radius:var(--_r);font-size:12px;letter-spacing:.06em;text-transform:uppercase;max-width:420px}
.v-line .title{font-weight:700;color:var(--_fg)}
.v-line .status,.v-line .artist{color:inherit}
@media (prefers-reduced-motion:reduce){.eq i{animation:none;transform:scaleY(.6)}*{transition:none!important}}
`;
