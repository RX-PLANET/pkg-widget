<script>
const GIS_URL = "https://accounts.google.com/gsi/client";
const LOAD_TIMEOUT = 10000;

// GIS 在同一页面共享初始化配置。多个挂载点不能相互覆盖 callback 和 nonce。
let sdkPending;
let active;

function loadGoogleIdentity() {
    const current = window.google?.accounts?.id;
    if (current) return Promise.resolve(current);
    if (sdkPending) return sdkPending;

    sdkPending = new Promise((resolve, reject) => {
        const existing = document.querySelector('script[src="' + GIS_URL + '"]');
        const script = existing || document.createElement("script");
        const finish = () => {
            clearTimeout(timer);
            script.removeEventListener("load", finish);
            script.removeEventListener("error", finish);
            const id = window.google?.accounts?.id;
            if (id) return resolve(id);
            if (!existing) script.remove();
            reject(new Error("Google Identity Services unavailable"));
        };
        const timer = setTimeout(finish, LOAD_TIMEOUT);
        script.addEventListener("load", finish);
        script.addEventListener("error", finish);
        if (!existing) {
            script.async = true;
            script.defer = true;
            script.referrerPolicy = "strict-origin-when-cross-origin";
            script.src = GIS_URL;
            document.head.appendChild(script);
        }
    }).finally(() => {
        sdkPending = null;
    });
    return sdkPending;
}

export default {
    name: "GoogleOneTap",
    props: {
        enabled: { type: Boolean, default: true },
        getChallenge: { type: Function, required: true },
    },
    emits: ["credential", "error"],
    data() {
        return { paused: false };
    },
    watch: {
        enabled(value) {
            if (value) this.prompt();
            else this.cancel();
        },
    },
    mounted() {
        this.prompt();
    },
    deactivated() {
        this.paused = true;
        this.cancel();
    },
    activated() {
        if (!this.paused) return;
        this.paused = false;
        this.prompt();
    },
    beforeUnmount() {
        this.cancel();
    },
    methods: {
        async prompt() {
            if (!this.enabled || this.paused || active || typeof window === "undefined") return;
            if (window.top !== window || !window.isSecureContext || !window.AbortController) return;

            const run = { owner: this, controller: new AbortController() };
            active = run;
            let stage = "sdk";
            try {
                const id = await loadGoogleIdentity();
                if (active !== run) return;

                stage = "challenge";
                const start = Date.now();
                run.timer = setTimeout(() => {
                    if (active === run) {
                        this.cancel();
                        this.$emit("error", "challenge");
                    }
                }, LOAD_TIMEOUT);
                const challenge = await this.getChallenge({ signal: run.controller.signal });
                if (active !== run) return;
                clearTimeout(run.timer);
                const { client_id, nonce, expires_in } = challenge;
                const expiresAt = start + expires_in * 1000;
                if (typeof client_id !== "string" || !client_id || typeof nonce !== "string" || !nonce ||
                    !Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
                    throw new Error("Invalid One Tap challenge");
                }

                stage = "prompt";
                run.id = id;
                run.timer = setTimeout(() => {
                    if (active === run) this.cancel();
                }, expiresAt - Date.now());
                id.initialize({
                    client_id,
                    nonce,
                    auto_select: false,
                    callback: (result) => {
                        if (active !== run) return;
                        clearTimeout(run.timer);
                        active = null;
                        if (!this.enabled || Date.now() >= expiresAt) return;
                        const credential = result?.credential;
                        if (typeof credential !== "string" || !credential) return this.$emit("error", "credential");
                        this.$emit("credential", { credential, nonce });
                    },
                });
                // FedCM 的显示时机由浏览器决定，不依赖 display / skipped 通知。
                id.prompt();
            } catch {
                if (active !== run) return;
                this.cancel();
                this.$emit("error", stage);
            }
        },
        cancel() {
            if (active?.owner !== this) return;
            const run = active;
            active = null;
            clearTimeout(run.timer);
            run.controller.abort();
            // SDK 尚未就绪，或浏览器已关闭提示时，取消失败也不能影响普通登录。
            try {
                run.id?.cancel();
            } catch {
                return;
            }
        },
    },
    render() {
        return null;
    },
};
</script>
