<script setup lang="ts">
import { computed, onMounted, ref, useTemplateRef } from "vue";
import { useI18n } from "vue-i18n";
import AppState from "@/AppState";
import BarAssistantClient from "@/api/BarAssistantClient";
import IngredientFinder from "@/components/IngredientFinder.vue";
import IngredientFinderBasic from "@/components/IngredientFinderBasic.vue";
import OverlayLoader from "@/components/OverlayLoader.vue";
import { useLowStockToast } from "@/composables/bar/useLowStockToast";
import { useSaltRimToast } from "@/composables/toast";
import { useBasicSearch } from "@/composables/useBasicSearch";

interface SelectedIngredient {
    id: number;
    name: string;
}

const props = defineProps<{ initialIngredient?: SelectedIngredient }>();
const emit = defineEmits<{ bottlesAdded: [ingredientId: number]; closed: [] }>();

const { t } = useI18n();
const toast = useSaltRimToast();
const appState = new AppState();
const { notifyLowStock } = useLowStockToast();
const shouldUseBasicSearch = useBasicSearch();
const barcodeInput = useTemplateRef<HTMLInputElement>("barcodeInput");
const isLoading = ref(false);
const ingredient = ref<SelectedIngredient | null>(props.initialIngredient ?? null);
const barcode = ref("");
const checkedBarcode = ref("");
const barcodeStatus = ref<"known" | "new" | "invalid" | null>(null);
// Number inputs give an empty string when they are cleared
const bottleSize = ref<number | "">(700);
const count = ref<number | "">(1);
const openVolume = ref<number | "">("");

const barcodeHint = computed(() => (barcodeStatus.value ? t(`stock.barcode-${barcodeStatus.value}`) : t("stock.barcode-hint")));

onMounted(() => barcodeInput.value?.focus());

async function checkBarcode() {
    const value = barcode.value.trim();
    if (value === checkedBarcode.value) {
        return;
    }

    checkedBarcode.value = value;
    barcodeStatus.value = null;
    if (!value) {
        return;
    }

    isLoading.value = true;
    try {
        const product = (await BarAssistantClient.getBarcodeProduct(appState.bar.id, value))?.data;
        if (product) {
            ingredient.value = { id: product.ingredient.id, name: product.ingredient.name };
            bottleSize.value = product.bottle_size_ml;
            barcodeStatus.value = "known";
        }
    } catch (e: any) {
        if (e.status === 404) {
            barcodeStatus.value = "new";
        } else if (e.status === 422) {
            barcodeStatus.value = "invalid";
        } else {
            checkedBarcode.value = "";
            toast.error(e.message);
        }
    } finally {
        isLoading.value = false;
    }
}

async function submit() {
    if (!ingredient.value) {
        return;
    }

    isLoading.value = true;
    try {
        const change = await BarAssistantClient.addBottles(appState.bar.id, {
            ingredient_id: ingredient.value.id,
            bottle_size_ml: Number(bottleSize.value),
            count: Number(count.value),
            open_volume_ml: openVolume.value === "" ? null : openVolume.value,
            barcode: barcode.value.trim() || null,
        });
        toast.default(t("stock.bottles-added", { name: ingredient.value.name }));
        notifyLowStock(change?.data);
        emit("bottlesAdded", ingredient.value.id);
    } catch (e: any) {
        toast.error(e.message);
    } finally {
        isLoading.value = false;
    }
}
</script>

<template>
    <form @submit.prevent="submit">
        <OverlayLoader v-if="isLoading" />
        <div class="dialog-title">{{ t("stock.add-bottle") }}</div>
        <div class="form-group">
            <label class="form-label" for="bottle-barcode">{{ t("stock.barcode") }}:</label>
            <!-- A USB scanner types the barcode and presses enter, that should not submit the form -->
            <input
                id="bottle-barcode"
                ref="barcodeInput"
                v-model="barcode"
                class="form-input"
                type="text"
                inputmode="numeric"
                autocomplete="off"
                @keydown.enter.prevent="checkBarcode"
                @change="checkBarcode"
            />
            <p class="form-input-hint" role="status">{{ barcodeHint }}</p>
        </div>
        <div class="form-group">
            <span class="form-label form-label--required">{{ t("ingredient.title") }}:</span>
            <div v-if="ingredient" class="form-input form-input--auto-height">
                {{ ingredient.name }} &middot; <a href="#" @click.prevent="ingredient = null">{{ t("stock.change-ingredient") }}</a>
            </div>
            <IngredientFinderBasic v-else-if="shouldUseBasicSearch" @ingredient-selected="ingredient = $event"></IngredientFinderBasic>
            <IngredientFinder v-else-if="appState.bar.search_token" :search-token="appState.bar.search_token" @ingredient-selected="ingredient = $event"></IngredientFinder>
        </div>
        <div class="sr-grid sr-grid--2-col">
            <div class="form-group">
                <label class="form-label form-label--required" for="bottle-size">{{ t("stock.bottle-size") }}:</label>
                <input id="bottle-size" v-model="bottleSize" class="form-input" type="number" min="0.01" step="0.01" required />
            </div>
            <div class="form-group">
                <label class="form-label form-label--required" for="bottle-count">{{ t("stock.bottle-count") }}:</label>
                <input id="bottle-count" v-model="count" class="form-input" type="number" min="1" required />
            </div>
        </div>
        <div class="form-group">
            <label class="form-label" for="bottle-open-volume">{{ t("stock.open-volume") }}:</label>
            <input id="bottle-open-volume" v-model="openVolume" class="form-input" type="number" min="0" :max="bottleSize" step="0.01" />
            <p class="form-input-hint">{{ t("stock.open-volume-hint") }}</p>
        </div>
        <div class="dialog-actions">
            <button type="button" class="button button--outline" @click="emit('closed')">{{ t("cancel") }}</button>
            <button type="submit" class="button button--dark" :disabled="isLoading || !ingredient">{{ t("save") }}</button>
        </div>
    </form>
</template>
