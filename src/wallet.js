// Connect wallet, with Privy. The build bundles this file into dist/wallet/.
// app.js loads it on the first click, or right away for a visitor who connected before.
import { createElement as h, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { PrivyProvider, getAccessToken, useConnectWallet, useLogin, usePrivy, useWallets } from "@privy-io/react-auth";

const KEY = "spawnix-wallet"; // "1" while a wallet is connected, nothing else is kept
const remember = on => { try { localStorage.setItem(KEY, on ? "1" : "0"); } catch { /* storage is off */ } };
const remembered = () => { try { return localStorage.getItem(KEY) === "1"; } catch { return false; } };

let show = () => {}, api, wanted = false;

// Signing in with a wallet has to be on in the Privy dashboard. While it is off, the wallet is only connected.
const canSignIn = id => fetch(`https://auth.privy.io/api/v1/apps/${id}`, { headers: { "privy-app-id": id } }).then(r => r.json()).then(a => a.wallet_auth === true).catch(() => false);

function Wallet({ signIn }) {
  const { ready, authenticated, user, logout } = usePrivy(), { wallets, ready: found } = useWallets(), active = useRef(remembered());
  const paint = () => {
    // Where signing in is on, a wallet counts only after its signature was accepted.
    const address = authenticated ? user?.wallet?.address : active.current && !signIn ? wallets[0]?.address : null;
    show(address ? { state: "on", address } : { state: ready && (found || !active.current) ? "off" : "busy" });
  };
  const done = () => { active.current = true; remember(true); paint(); };
  const { login } = useLogin({ onComplete: done, onError: paint });
  const { connectWallet } = useConnectWallet({ onSuccess: () => { if (!signIn) done(); }, onError: paint });
  useEffect(() => {
    api = {
      connect: () => signIn && !authenticated ? login({ loginMethods: ["wallet"] }) : connectWallet(),
      async disconnect() {
        active.current = false; remember(false);
        wallets.forEach(w => w.disconnect());
        if (authenticated) await logout();
        paint();
      },
    };
    if (!ready) return;
    paint();
    if (wanted) { wanted = false; api.connect(); }
  });
  return null;
}

export async function start({ appId, onChange }) {
  show = onChange;
  const signIn = await canSignIn(appId), el = document.body.appendChild(document.createElement("div"));
  createRoot(el).render(h(PrivyProvider, {
    appId,
    config: {
      loginMethods: signIn ? ["wallet"] : undefined,
      appearance: { theme: "#0d0d0d", accentColor: "#39ff14", logo: "", landingHeader: "Connect wallet", showWalletLoginFirst: true, walletChainType: "ethereum-only" },
      embeddedWallets: { ethereum: { createOnLogin: "off" } },
    },
  }, h(Wallet, { signIn })));
}
export const connect = () => { if (api) api.connect(); else wanted = true; };
// Proves to our own server who is signed in. Empty for a visitor who is not.
export const token = () => getAccessToken().catch(() => null);
export const disconnect = () => api?.disconnect();
