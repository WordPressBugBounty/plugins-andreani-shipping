<?php
/**
 * Template: Página Productos
 *
 * @package AndreaniPlugin
 */

defined( 'ABSPATH' ) || exit;
?>
<div class="wrap andreani-products-wrap" data-async-load="true">

	<hr class="wp-header-end">

	<div class="andreani-page-card">
		<?php
		$andreani_page_title  = __( 'Mis productos', 'andreani-shipping' );
		require ANDREANI_PLUGIN_DIR . 'includes/admin/views/page-card-header.php';
		?>
		<div class="andreani-page-card__body">

	<?php
	Andreani_Products_Stats::finish_small_backfill();
	$counts    = Andreani_Products_Stats::get_counts();
	$analyzing = Andreani_Products_Stats::progress();
	?>
	<?php
	$analyzing_done  = $analyzing ? (int) $analyzing['done'] : 0;
	$analyzing_total = $analyzing ? (int) $analyzing['total'] : 0;
	$analyzing_pct   = $analyzing_total > 0 ? (int) floor( $analyzing_done * 100 / $analyzing_total ) : 0;
	?>
	<div id="andreani-products-analyzing" class="andreani-products-inline-msg andreani-products-inline-msg--info andreani-analyzing" role="status" <?php echo $analyzing ? '' : 'hidden'; ?>>
		<div class="andreani-analyzing__head">
			<strong><?php esc_html_e( 'Analizando tu catálogo…', 'andreani-shipping' ); ?></strong>
			<span class="andreani-analyzing__percent" data-analyzing="percent"><?php echo esc_html( $analyzing_pct ); ?>%</span>
		</div>
		<progress class="andreani-analyzing__bar" data-analyzing="bar" max="100" value="<?php echo esc_attr( $analyzing_pct ); ?>" aria-label="<?php esc_attr_e( 'Avance del análisis del catálogo', 'andreani-shipping' ); ?>"></progress>
		<div class="andreani-analyzing__foot">
			<span>
				<?php
				/* translators: 1: productos analizados, 2: total de productos */
				printf( esc_html__( '%1$s de %2$s productos', 'andreani-shipping' ), '<span data-analyzing="done">' . esc_html( number_format_i18n( $analyzing_done ) ) . '</span>', '<span data-analyzing="total">' . esc_html( number_format_i18n( $analyzing_total ) ) . '</span>' );
				?>
			</span>
			<span class="andreani-analyzing__eta" data-analyzing="eta" hidden></span>
			<button type="button" class="andr-btn andr-btn--secondary andr-btn--sm andreani-analyzing__now" id="andreani-analyze-now"><?php esc_html_e( 'Analizar ahora', 'andreani-shipping' ); ?></button>
		</div>
		<p class="andreani-analyzing__hint" data-analyzing="hint" hidden><?php esc_html_e( 'Podés salir de esta pantalla: el análisis retoma donde quedó.', 'andreani-shipping' ); ?></p>
	</div>
	<form method="get" id="andreani-products-form">
		<input type="hidden" name="page" value="andreani-products" />

		<div class="andreani-toolbar">
			<div class="andreani-toolbar__search">
				<input type="search" name="s" id="andreani-products-search" class="andreani-search-input" placeholder="<?php esc_attr_e( 'Buscar por nombre o SKU…', 'andreani-shipping' ); ?>" value="<?php echo esc_attr( isset( $_REQUEST['s'] ) ? sanitize_text_field( wp_unslash( $_REQUEST['s'] ) ) : '' ); // phpcs:ignore WordPress.Security.NonceVerification.Recommended ?>" />
				<button type="submit" class="andreani-icon-btn andreani-icon-btn--bordered" title="<?php esc_attr_e( 'Buscar', 'andreani-shipping' ); ?>" aria-label="<?php esc_attr_e( 'Buscar', 'andreani-shipping' ); ?>">
					<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
				</button>
				<button type="button" class="andreani-icon-btn andreani-icon-btn--bordered" id="andreani-products-refresh" title="<?php esc_attr_e( 'Refrescar', 'andreani-shipping' ); ?>" aria-label="<?php esc_attr_e( 'Refrescar', 'andreani-shipping' ); ?>">
					<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg>
				</button>
			</div>

			<div class="andreani-toolbar__filters">
				<?php
				$andreani_option = static function ( $group, $value, $label, $extra = array() ) use ( $counts ) {
					return array_merge(
						array(
							'group' => $group,
							'value' => $value,
							'label' => $label,
							'count' => isset( $counts[ $value ] ) ? $counts[ $value ] : null,
						),
						$extra
					);
				};

				$andreani_strings = Andreani_Product_Bultos::get_ui_strings();
				$andreani_cajas   = array(
					$andreani_option( 'mode', Andreani_Product_Bultos::MODE_SINGLE, __( 'En una caja', 'andreani-shipping' ), array( 'help' => $andreani_strings['kind_box_hint'] ) ),
					$andreani_option( 'mode', Andreani_Product_Bultos::MODE_APILADO, __( 'Se apilan', 'andreani-shipping' ), array( 'help' => $andreani_strings['kind_stack_hint'] ) ),
					$andreani_option( 'mode', Andreani_Product_Bultos::MODE_MULTIBULTO, __( 'Varias cajas', 'andreani-shipping' ), array( 'help' => $andreani_strings['kind_multi_hint'] ) ),
				);
				if ( Andreani_Product_Bultos::overflow_supported() ) {
					$andreani_cajas[] = $andreani_option( 'overflow', Andreani_Product_Bultos::OVERFLOW_SEPARATE, __( 'Cada caja con su etiqueta', 'andreani-shipping' ) );
				}
				foreach ( $andreani_cajas as $andreani_i => $andreani_fila ) {
					$andreani_cajas[ $andreani_i ]['node'] = Andreani_Products_List::filter_icon( $andreani_fila['value'] );
				}

				$andreani_paquetes = array();
				foreach ( Andreani_Store_Boxes::all() as $andreani_caja ) {
					$andreani_paquetes[] = $andreani_option(
						'package',
						$andreani_caja['id'],
						$andreani_caja['name'],
						array(
							'node' => Andreani_Products_List::package_thumb( $andreani_caja ),
							'help' => Andreani_Store_Boxes::dims_text( $andreani_caja ),
						)
					);
				}
				$andreani_paquetes[] = $andreani_option(
					'package',
					'unassigned',
					__( 'Sin paquete asignado', 'andreani-shipping' ),
					array(
						'node'      => Andreani_Products_List::filter_icon( 'unassigned' ),
						'separated' => ! empty( $andreani_paquetes ),
					)
				);

				$andreani_pills = array(
					array( 'product-boxes', __( 'Cajas', 'andreani-shipping' ), $andreani_cajas ),
					array( 'product-package', __( 'Paquete', 'andreani-shipping' ), $andreani_paquetes ),
					array(
						'product-service',
						__( 'Servicio', 'andreani-shipping' ),
						array(
							$andreani_option( 'service', Andreani_Products_Stats::CLASS_PAQUETERIA, __( 'Paquetería', 'andreani-shipping' ), array( 'node' => Andreani_Product_Bultos::service_icon( 'paqueteria' ), 'help' => $andreani_strings['pack_home_or_branch'] ) ),
							$andreani_option( 'service', Andreani_Products_Stats::CLASS_BIGGER, __( 'Bigger', 'andreani-shipping' ), array( 'node' => Andreani_Product_Bultos::service_icon( 'bigger' ), 'help' => $andreani_strings['big_home_only'] ) ),
							$andreani_option( 'service', Andreani_Products_Stats::CLASS_MISSING, __( 'Faltan medidas', 'andreani-shipping' ), array( 'separated' => true, 'node' => Andreani_Products_List::filter_icon( Andreani_Products_Stats::CLASS_MISSING ) ) ),
						),
					),
				);

				$andreani_pill_body = '';
				foreach ( $andreani_pills as list( $andreani_pill_key, $andreani_pill_title, $andreani_pill_options ) ) {
					require ANDREANI_PLUGIN_DIR . 'includes/admin/views/filter-pill.php';
				}
				?>
			</div>

			<div class="andreani-toolbar__utils">
				<button type="button" class="andr-btn andr-btn--primary andreani-toolbar__sim" id="andreani-test-cart-toggle" aria-expanded="false" aria-controls="andreani-test-cart">
					<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2.5 3.5h2.6l2.4 11.2a1.6 1.6 0 0 0 1.6 1.3h8.6a1.6 1.6 0 0 0 1.6-1.2l1.7-7.3H6.1"/></svg>
					<?php esc_html_e( 'Carrito de prueba', 'andreani-shipping' ); ?>
					<span class="andreani-toolbar__sim-count" hidden></span>
				</button>
			</div>

		</div>

		<?php
		$andreani_applied_id = 'andreani-products-pills';
		require ANDREANI_PLUGIN_DIR . 'includes/admin/views/active-pills.php';
		?>

		<div class="andr-dispatch__warnbox" id="andreani-products-missing"<?php echo $counts[ Andreani_Products_Stats::FILTER_MISSING ] > 0 ? '' : ' hidden'; ?>>
			<span>
				<?php
				printf(
					/* translators: %s: cantidad de productos sin medidas */
					esc_html__( 'Productos sin medidas: %s. No se pueden enviar con Andreani', 'andreani-shipping' ),
					'<span data-count="missing">' . esc_html( number_format_i18n( $counts[ Andreani_Products_Stats::FILTER_MISSING ] ) ) . '</span>'
				); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
				?>
				&middot; <button type="button" class="andr-pem__hint-action" id="andreani-products-missing-link"><?php esc_html_e( 'Ver', 'andreani-shipping' ); ?></button>
			</span>
		</div>

		<div class="andreani-bulk" id="andreani-bulk" hidden>
			<span class="andreani-bulk__count" id="andreani-bulk-count" aria-live="polite"></span>
			<?php if ( Andreani_Product_Bultos::overflow_supported() ) : ?>
			<button type="button" class="andr-btn andr-btn--secondary andr-btn--sm andreani-bulk__btn" data-bulk-overflow="<?php echo esc_attr( Andreani_Product_Bultos::OVERFLOW_SEPARATE ); ?>"><?php esc_html_e( 'Cada caja con su etiqueta', 'andreani-shipping' ); ?></button>
			<button type="button" class="andr-btn andr-btn--secondary andr-btn--sm andreani-bulk__btn" data-bulk-overflow="<?php echo esc_attr( Andreani_Product_Bultos::OVERFLOW_TOGETHER ); ?>"><?php esc_html_e( 'Todo junto', 'andreani-shipping' ); ?></button>
			<?php endif; ?>
			<button type="button" class="andr-btn andr-btn--secondary andr-btn--sm andreani-bulk__btn" id="andreani-bulk-pkg-open" aria-expanded="false" aria-controls="andreani-bulk-pkg-panel"><?php esc_html_e( 'Asignar paquete…', 'andreani-shipping' ); ?></button>
			<div class="andreani-bulk__pkg" id="andreani-bulk-pkg-panel" hidden
				data-confirm="<?php /* translators: %d: cantidad de productos */ echo esc_attr__( '%d productos pasan a «Varias cajas». ¿Asignar igual?', 'andreani-shipping' ); ?>"
				data-none="<?php echo esc_attr__( 'Todavía no guardaste paquetes. Creá uno en Paquetes guardados.', 'andreani-shipping' ); ?>"
				data-boxes-label="<?php echo esc_attr__( 'Cajas y sobres', 'andreani-shipping' ); ?>"
				data-sets-label="<?php echo esc_attr__( 'Juegos de cajas', 'andreani-shipping' ); ?>">
				<select id="andreani-bulk-pkg-select" class="andr-pkg__select" aria-label="<?php esc_attr_e( 'Paquete', 'andreani-shipping' ); ?>"></select>
				<button type="button" class="andr-btn andr-btn--primary andr-btn--sm" id="andreani-bulk-pkg-apply"><?php esc_html_e( 'Asignar', 'andreani-shipping' ); ?></button>
				<button type="button" class="andr-btn andr-btn--ghost andr-btn--sm" id="andreani-bulk-pkg-cancel"><?php esc_html_e( 'Cancelar', 'andreani-shipping' ); ?></button>
				<p class="andreani-bulk__pkgmsg" id="andreani-bulk-pkg-msg" role="status" hidden></p>
			</div>
		</div>
		<div id="andreani-products-table-container" data-per-page="<?php echo esc_attr( Andreani_Products_List::resolve_per_page() ); ?>">
			<?php Andreani_Admin_Loader::render( '', Andreani_Admin_Loader::SIZE_LG, Andreani_Admin_Loader::products_phrases() ); ?>
		</div>

		<?php $current_per_page = Andreani_Products_List::resolve_per_page(); ?>
	</form>
		</div>
	</div>
</div>

<?php require ANDREANI_PLUGIN_DIR . 'includes/admin/views/product-editor-panel.php'; ?>
<?php require ANDREANI_PLUGIN_DIR . 'includes/admin/views/test-cart-panel.php'; ?>
