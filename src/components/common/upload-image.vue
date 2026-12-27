<template>
    <div class="w-upload-image">
        <div
            v-if="data"
            class="u-image"
            :style="{ width, height }"
            :class="{ 'is-circle': isCircle }"
        >
            <img class="u-image-pic" :src="data" />
            <i class="u-image-mask"></i>
            <i class="u-image-delete" title="移除" @click="remove"
                ><img src="../../assets/img/trash.svg" alt="移除"
            /></i>
        </div>
        <div v-else class="u-upload" :class="{ 'is-circle': isCircle }" @click="select" :style="{ width, height }" v-loading="loading">
            <i class="u-upload-icon">＋</i>
        </div>
        <input
            class="u-upload-input"
            type="file"
            @change="add"
            ref="uploadInput"
            :accept="accept"
        />
    </div>
</template>

<script>
import {buildOssSuffix} from "@2kog/pkg-common/utils/common";
export default {
    name: "UploadImage",
    emits: ["update", "error"],
    props: {
        // 图片地址
        url: {
            type: String,
            default: "",
        },
        defaultAvatar: {
            type: String,
            required: false,
            default: "",
        },
        size: {
            type: Array,
            default: [120, 120],
        },
        shape: {
            type: String,
            default: "square",
        },
        uploadFn: {
            type: Function,
            default: () => {},
            required: true,
        },
        domain: {
            type: String,
            default: "",
            required: true,
        },
        accept: {
            type: Array,
            default: () => [
                ".jpg",
                ".jpeg",
                ".png",
                ".gif",
                ".bmp",
                ".webp",
                ".heic",
                ".heif",
            ],
        },
    },
    data() {
        return {
            data: "",
            file: null,

            loading: false,
        };
    },
    computed: {
        isCircle() {
            return this.shape === "circle";
        },
        width() {
            return this.size[0] + "px";
        },
        height() {
            return this.size[1] + "px";
        },
    },
    watch: {
        url: {
            handler: function (val) {
                this.data = val ? this.getAvatar(val) : this.defaultAvatar;
            },
            immediate: true,
        }
    },
    methods: {
        select: function () {
            this.$refs.uploadInput.dispatchEvent(new MouseEvent("click"));
        },
        getAvatar(url) {
            if (!url || /^(https?:|data:|blob:|\/\/)/i.test(url)) return url;
            const size = this.size.map((item) => item * 2);
            return this.domain + url + buildOssSuffix(size);
        },
        async add(e) {
            const input = e.target;
            const file = input.files?.[0];
            if (!file || this.loading) return;

            this.file = file;
            this.loading = true;
            try {
                const res = await this.uploadFn(file);
                const url = res?.data?.data;
                if (typeof url !== "string" || !url.trim()) {
                    throw new Error("上传结果缺少图片地址");
                }
                this.data = this.getAvatar(url);
                this.$emit("update", url);
            } catch (error) {
                this.$emit("error", error);
            } finally {
                input.value = "";
                this.loading = false;
            }
        },
        remove: function () {
            this.$refs.uploadInput.value = "";
            this.data = "";
            this.file = null;
            this.$emit("update", "");
        },
    },
};
</script>

<style lang="less">
@import "../../assets/css/component/upload-image.less";
</style>
