<script setup lang="ts">
import { computed } from "vue";
import type { IngredientStock } from "@/composables/bar/useBarStock";
import { useStockFormat } from "@/composables/bar/useStockFormat";

/** Stock of one ingredient, one item per bottle size */
const props = defineProps<{ stock: IngredientStock[] }>();

const { formatBottle, formatLevel } = useStockFormat();

const isEmpty = computed(() => props.stock.every((s) => s.total_ml <= 0));
// An empty size is only worth showing when there is nothing else left
const visibleSizes = computed(() => (isEmpty.value ? props.stock : props.stock.filter((s) => s.total_ml > 0)));
</script>

<template>
    <div v-if="stock.length > 0" class="stock-badge" :class="{ 'stock-badge--empty': isEmpty }">
        <div v-for="size in visibleSizes" :key="size.bottle_size_ml">
            <strong>{{ formatBottle(size) }}:</strong> {{ formatLevel(size) }}
        </div>
    </div>
</template>

<style scoped>
.stock-badge {
    width: fit-content;
    padding: var(--gap-size-1) var(--gap-size-2);
    border-radius: var(--radius-1);
    background-color: var(--clr-gray-100);
    color: var(--clr-gray-800);
    font-size: 0.85rem;

    .dark-theme & {
        background-color: var(--clr-gray-700);
        color: var(--clr-gray-100);
    }
}

.stock-badge--empty,
.dark-theme .stock-badge--empty {
    background-color: var(--clr-red-200);
    color: var(--clr-red-700);
}
</style>
