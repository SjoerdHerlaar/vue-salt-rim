<script setup lang="ts">
import { useI18n } from "vue-i18n";

const emit = defineEmits<{ retry: [] }>();
const { t } = useI18n();
</script>

<template>
    <div class="error" role="alert">
        <p>{{ t("party-mode.load-error") }}</p>
        <button type="button" class="button button--dark" @click="emit('retry')">{{ t("party-mode.try-again") }}</button>
    </div>
</template>

<style scoped>
.error {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--gap-size-3);
    padding: 3rem 0;
    font-size: 1.25rem;
}
</style>
