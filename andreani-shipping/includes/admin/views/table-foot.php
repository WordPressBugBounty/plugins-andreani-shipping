<?php
/**
 * Pie de grilla: "Por página" a la izquierda y la paginación a la derecha.
 *
 * @package AndreaniPlugin
 * @var int[] $per_page_options Cantidades ofrecidas.
 * @var int   $current_per_page Cantidad elegida.
 * @var int   $paged            Página actual.
 * @var int   $total_pages      Total de páginas.
 */

defined( 'ABSPATH' ) || exit;
?>
<div class="andreani-table-foot">
	<?php require ANDREANI_PLUGIN_DIR . 'includes/admin/views/per-page.php'; ?>
	<?php require ANDREANI_PLUGIN_DIR . 'includes/admin/views/pagination.php'; ?>
</div>
