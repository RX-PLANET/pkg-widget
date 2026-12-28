<template>
    <el-dropdown
        class="c-language-dropdown"
        :class="{ 'is-dark': dark }"
        trigger="click"
        placement="bottom-end"
        popper-class="c-language-dropdown-menu"
        :show-arrow="false"
        :offset="6"
        @command="$emit('change', $event)"
    >
        <button type="button" :aria-label="label ? label + ' · ' + languageName : languageName">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
                <circle cx="12" cy="12" r="9.5" />
                <ellipse cx="12" cy="12" rx="4.2" ry="9.5" />
                <path d="M2.5 12h19" />
            </svg>
            <span>{{ languageName }}</span>
            <el-icon><ArrowDown /></el-icon>
        </button>
        <template #dropdown>
            <el-dropdown-menu>
                <el-dropdown-item
                    v-for="item in languages"
                    :key="item.langCode"
                    :command="item.langCode"
                    :class="{ 'is-current': item.langCode === lang }"
                >
                    {{ item.name }}
                    <el-icon v-if="item.langCode === lang"><Check /></el-icon>
                </el-dropdown-item>
            </el-dropdown-menu>
        </template>
    </el-dropdown>
</template>

<script>
import { ArrowDown, Check } from "@element-plus/icons-vue";
import { languages } from "@2kog/pkg-common/data/language.json";

export default {
    name: "LanguageDropdown",
    components: { ArrowDown, Check },
    props: {
        dark: Boolean,
        label: String,
        lang: { type: String, required: true },
    },
    emits: ["change"],
    data() {
        return { languages };
    },
    computed: {
        languageName() {
            return this.languages.find((item) => item.langCode === this.lang)?.name || this.lang;
        },
    },
};
</script>

<style lang="less">
.c-language-dropdown {
    button {
        display: flex;
        align-items: center;
        justify-content: space-between;
        width: 124px;
        height: 38px;
        padding: 0 12px;
        border: none;
        border-radius: 10px;
        background: transparent;
        color: #535e78;
        font-size: 14px;
        cursor: pointer;

        &:hover, &[aria-expanded="true"], &:focus-visible {
            background: rgba(255, 255, 255, 0.8);
            color: var(--el-color-primary, #6777ef);
        }
        &:focus-visible { outline: 2px solid var(--el-color-primary, #6777ef); }
        .el-icon { font-size: 12px; }
        &[aria-expanded="true"] .el-icon { transform: rotate(180deg); }
    }

    &.is-dark button {
        color: #e3eaf5;
        &:hover, &[aria-expanded="true"], &:focus-visible {
            background: rgba(255, 255, 255, 0.1);
            color: #fff;
        }
        &:focus-visible { outline-color: #aabaff; }
    }

    @media (max-width: 800px) {
        button { width: 60px; height: 44px; }
        span { display: none; }
    }
}

.c-language-dropdown-menu.el-popper {
    border: none;
    border-radius: 12px;
    box-shadow: 0 8px 30px rgba(39, 49, 96, 0.12);
    overflow: hidden;

    .el-dropdown-menu { padding: 5px; }
    .el-dropdown-menu__item {
        min-width: 114px;
        justify-content: space-between;
        padding: 7px 12px;
        border-radius: 8px;
        color: #535e78;

        &.is-current { color: var(--el-color-primary, #6777ef); font-weight: 600; }
        &:focus, &:hover { background: #f2f4ff; }
        .el-icon { margin: 0; }
    }
}
</style>
