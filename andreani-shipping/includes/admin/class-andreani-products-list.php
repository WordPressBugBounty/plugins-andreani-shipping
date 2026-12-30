<?php
/**
 * Datos de la grilla de productos para la página "Productos".
 *
 * @package AndreaniPlugin
 */

defined( 'ABSPATH' ) || exit;

class Andreani_Products_List {

	const PER_PAGE_DEFAULT = 10;
	const PER_PAGE_OPTIONS = array( 5, 10, 25 );

	public static function resolve_per_page() {
		if ( isset( $_REQUEST['per_page'] ) ) { // phpcs:ignore WordPress.Security.NonceVerification.Recommended
			$candidate = absint( $_REQUEST['per_page'] );
			if ( in_array( $candidate, self::PER_PAGE_OPTIONS, true ) ) {
				return $candidate;
			}
		}
		return self::PER_PAGE_DEFAULT;
	}

	public static function clamp_per_page( $per_page ) {
		return max( 1, min( absint( $per_page ), max( self::PER_PAGE_OPTIONS ) ) );
	}

	/**
	 * Consulta acotada sobre la clasificación persistida: filtra, busca por nombre
	 * y por SKU (el de Andreani y el nativo de Woo) y pagina en SQL.
	 *
	 * @param array $args {
	 *   search  string Texto a buscar.
	 *   filter  string Filtro de Andreani_Products_Stats.
	 *   limit   int    Tope de filas.
	 *   offset  int    Filas a saltear.
	 *   count   bool   Devolver solo el total.
	 * }
	 * @return string SQL ya preparado.
	 */
	public static function build_query( array $args ) {
		global $wpdb;

		$search     = isset( $args['search'] ) ? trim( (string) $args['search'] ) : '';
		$conditions = Andreani_Products_Stats::filter_conditions( isset( $args['filter'] ) ? $args['filter'] : '' );
		$classes    = ! empty( $args['service'] ) ? $args['service'] : $conditions['classes'];
		$modes      = ! empty( $args['modes'] ) ? $args['modes'] : ( '' !== $conditions['mode'] ? array( $conditions['mode'] ) : array() );
		$overflows  = ! empty( $args['overflows'] ) ? $args['overflows'] : array();
		$lookup     = $wpdb->prefix . 'wc_product_meta_lookup';

		$joins  = $wpdb->prepare( "LEFT JOIN {$wpdb->postmeta} cls ON cls.post_id = p.ID AND cls.meta_key = %s", Andreani_Products_Stats::META_CLASS ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		$where  = array( "p.post_type IN ('product', 'product_variation')", "p.post_status = 'publish'" );
		$joins .= " LEFT JOIN {$lookup} l ON l.product_id = p.ID";

		if ( empty( $classes ) ) {
			$where[] = $wpdb->prepare( '(cls.meta_value IS NULL OR cls.meta_value <> %s)', Andreani_Products_Stats::CLASS_NA ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
		} else {
			$where[] = $wpdb->prepare( 'cls.meta_value IN (' . implode( ', ', array_fill( 0, count( $classes ), '%s' ) ) . ')', $classes ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
		}

		if ( ! empty( $modes ) ) {
			$joins  .= $wpdb->prepare( " INNER JOIN {$wpdb->postmeta} md ON md.post_id = p.ID AND md.meta_key = %s AND md.meta_value IN (" . implode( ', ', array_fill( 0, count( $modes ), '%s' ) ) . ')', array_merge( array( Andreani_Products_Stats::META_MODE ), $modes ) ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
		}

		if ( ! empty( $overflows ) ) {
			$joins .= $wpdb->prepare( " LEFT JOIN {$wpdb->postmeta} ov ON ov.post_id = p.ID AND ov.meta_key = %s", Andreani_Product_Bultos::OVERFLOW_META ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared

			$joins .= $wpdb->prepare( " LEFT JOIN {$wpdb->postmeta} mo ON mo.post_id = p.ID AND mo.meta_key = %s", Andreani_Products_Stats::META_MODE ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared

			$explicit = array_values( array_diff( $overflows, array( Andreani_Product_Bultos::OVERFLOW_INHERIT ) ) );
			$parts    = array();

			if ( in_array( Andreani_Product_Bultos::OVERFLOW_TOGETHER, $explicit, true ) ) {
				$explicit = array_values( array_diff( $explicit, array( Andreani_Product_Bultos::OVERFLOW_TOGETHER ) ) );
				$parts[]  = $wpdb->prepare( '((ov.meta_value IS NULL OR ov.meta_value <> %s) AND (mo.meta_value IS NULL OR mo.meta_value <> %s))', Andreani_Product_Bultos::OVERFLOW_SEPARATE, Andreani_Product_Bultos::MODE_MULTIBULTO ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
			}

			if ( in_array( Andreani_Product_Bultos::OVERFLOW_SEPARATE, $explicit, true ) ) {
				$parts[] = $wpdb->prepare( '(ov.meta_value = %s OR mo.meta_value = %s)', Andreani_Product_Bultos::OVERFLOW_SEPARATE, Andreani_Product_Bultos::MODE_MULTIBULTO ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
			}

			if ( in_array( Andreani_Product_Bultos::OVERFLOW_INHERIT, $overflows, true ) ) {
				$parts[] = $wpdb->prepare( '(ov.meta_value IS NULL AND (mo.meta_value IS NULL OR mo.meta_value <> %s))', Andreani_Product_Bultos::MODE_MULTIBULTO ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
			}

			$where[] = '(' . implode( ' OR ', $parts ) . ')';
		}

		$packages = ! empty( $args['packages'] ) ? $args['packages'] : array();
		$refs     = array_values( array_diff( $packages, array( 'unassigned' ) ) );
		$parts    = array();

		if ( ! empty( $refs ) ) {
			$in      = implode( ', ', array_fill( 0, count( $refs ), '%s' ) );
			$parts[] = $wpdb->prepare( // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared, WordPress.DB.PreparedSQLPlaceholders.UnfinishedPrepare
				"(EXISTS (SELECT 1 FROM {$wpdb->postmeta} br WHERE br.post_id = p.ID AND br.meta_key = %s AND br.meta_value IN ({$in}))"
				. " OR (p.post_parent <> 0 AND NOT EXISTS (SELECT 1 FROM {$wpdb->postmeta} vm WHERE vm.post_id = p.ID AND vm.meta_key = %s)"
				. " AND EXISTS (SELECT 1 FROM {$wpdb->postmeta} pr WHERE pr.post_id = p.post_parent AND pr.meta_key = %s AND pr.meta_value IN ({$in}))))",
				array_merge( array( Andreani_Product_Bultos::BOX_REF_META ), $refs, array( Andreani_Product_Bultos::MODE_META, Andreani_Product_Bultos::BOX_REF_META ), $refs )
			);
		}

		if ( in_array( 'unassigned', $packages, true ) ) {
			$parts[] = '(' . $wpdb->prepare( // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
				"NOT EXISTS (SELECT 1 FROM {$wpdb->postmeta} br WHERE br.post_id = p.ID AND br.meta_key = %s AND br.meta_value <> '')"
				. " AND (p.post_parent = 0 OR EXISTS (SELECT 1 FROM {$wpdb->postmeta} vm WHERE vm.post_id = p.ID AND vm.meta_key = %s)"
				. " OR NOT EXISTS (SELECT 1 FROM {$wpdb->postmeta} pr WHERE pr.post_id = p.post_parent AND pr.meta_key = %s AND pr.meta_value <> ''))",
				Andreani_Product_Bultos::BOX_REF_META,
				Andreani_Product_Bultos::MODE_META,
				Andreani_Product_Bultos::BOX_REF_META
			) . ')';
		}

		if ( ! empty( $parts ) ) {
			$where[] = '(' . implode( ' OR ', $parts ) . ')';
		}

		if ( '' !== $search ) {
			$like    = '%' . $wpdb->esc_like( $search ) . '%';
			$joins  .= $wpdb->prepare( " LEFT JOIN {$wpdb->postmeta} own ON own.post_id = p.ID AND own.meta_key = %s", Andreani_Product_Bultos::SKU_META_KEY ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
			$where[] = $wpdb->prepare( '(p.post_title LIKE %s OR l.sku LIKE %s OR own.meta_value LIKE %s)', $like, $like, $like ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
		}

		$from = "FROM {$wpdb->posts} p {$joins} WHERE " . implode( ' AND ', $where );

		if ( ! empty( $args['count'] ) ) {
			return "SELECT COUNT(*) {$from}";
		}

		$limit  = max( 1, (int) ( isset( $args['limit'] ) ? $args['limit'] : self::PER_PAGE_DEFAULT ) );
		$offset = max( 0, (int) ( isset( $args['offset'] ) ? $args['offset'] : 0 ) );

		return "SELECT p.ID {$from} ORDER BY p.post_title ASC, p.ID ASC LIMIT {$limit} OFFSET {$offset}";
	}

	/**
	 * @param array $args Ver build_query().
	 * @return int[]
	 */
	public static function query_ids( array $args ) {
		global $wpdb;

		return array_map( 'intval', (array) $wpdb->get_col( self::build_query( $args ) ) ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
	}

	/**
	 * @param array $args Ver build_query().
	 * @return int
	 */
	public static function query_total( array $args ) {
		global $wpdb;

		return (int) $wpdb->get_var( self::build_query( array_merge( $args, array( 'count' => true ) ) ) ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
	}

	/**
	 * Devuelve productos WooCommerce con sus dimensiones.
	 * Los productos variables se omiten; se listan sus variaciones.
	 *
	 * @param array $args {
	 *   search   string  Filtro por nombre o SKU.
	 *   filter   string  Uno de los filtros de Andreani_Products_Stats.
	 *   service  array   Servicios (OR entre sí): paqueteria, bigger, missing.
	 *   modes    array   Modos de despacho (OR entre sí): single, apilado, multibulto.
	 *   per_page int     Registros por página.
	 *   paged    int     Página actual.
	 * }
	 * @return array{ items: array, total: int }
	 */
	public static function get_products_data( $args = array() ) {
		$per_page = self::clamp_per_page( isset( $args['per_page'] ) ? $args['per_page'] : self::PER_PAGE_DEFAULT );
		$paged    = isset( $args['paged'] ) ? max( 1, absint( $args['paged'] ) ) : 1;

		$query = array(
			'search' => isset( $args['search'] ) ? sanitize_text_field( $args['search'] ) : '',
			'filter'  => isset( $args['filter'] ) ? Andreani_Products_Stats::sanitize_filter( $args['filter'] ) : '',
			'service' => isset( $args['service'] ) ? Andreani_Products_Stats::sanitize_list( $args['service'], Andreani_Products_Stats::SERVICES ) : array(),
			'modes'   => isset( $args['modes'] ) ? Andreani_Products_Stats::sanitize_list( $args['modes'], Andreani_Products_Stats::MODES ) : array(),
			'overflows' => isset( $args['overflows'] ) ? Andreani_Products_Stats::sanitize_list( $args['overflows'], Andreani_Products_Stats::OVERFLOWS ) : array(),
			'packages' => isset( $args['packages'] ) ? Andreani_Products_Stats::sanitize_list( $args['packages'], self::package_values() ) : array(),
		);

		$total = self::query_total( $query );
		$items = array();

		if ( $total > 0 ) {
			$ids = self::query_ids( array_merge( $query, array(
				'limit'  => $per_page,
				'offset' => ( $paged - 1 ) * $per_page,
			) ) );

			foreach ( $ids as $id ) {
				$product = wc_get_product( $id );
				if ( $product ) {
					$items[] = self::build_item( $product );
				}
			}
		}

		return array(
			'items' => $items,
			'total' => $total,
		);
	}

	/**
	 * Construye el array de datos de un producto individual.
	 *
	 * @param WC_Product $product
	 * @return array
	 */
	public static function build_item( $product ) {
		$product_id = $product->get_id();

		$thumb_id  = $product->get_image_id();
		$thumb_url = $thumb_id ? wp_get_attachment_image_url( $thumb_id, array( 40, 40 ) ) : '';

		$bultos_adicionales = Andreani_Package_Builder::resolve_bultos( $product );
		$apilado            = Andreani_Package_Builder::resolve_apilado( $product );
		$classification     = Andreani_Products_Stats::classify_product( $product );

		$edit_url = $product->is_type( 'variation' )
			? get_edit_post_link( $product->get_parent_id(), 'raw' )
			: get_edit_post_link( $product_id, 'raw' );

		$thumb_units = ! empty( $apilado ) ? min( 3, (int) $apilado['maxStackableUnits'] ) : 1;
		$assigned    = Andreani_Package_Builder::assigned_package( $product );
		$measures    = Andreani_Package_Builder::unit_measures( $product );

		return array(
			'box_ref'       => $assigned['ref'],
			'package_state' => $assigned['state'],
			'package'       => $assigned['package'],
			'eff'           => array(
				'length' => Andreani_Order_Mapper::round_measure( Andreani_Order_Mapper::convert_cm_to_dimension_unit( $measures['depth'] ) ),
				'width'  => Andreani_Order_Mapper::round_measure( Andreani_Order_Mapper::convert_cm_to_dimension_unit( $measures['width'] ) ),
				'height' => Andreani_Order_Mapper::round_measure( Andreani_Order_Mapper::convert_cm_to_dimension_unit( $measures['height'] ) ),
				'weight' => Andreani_Order_Mapper::round_measure( Andreani_Order_Mapper::convert_kg_to_weight_unit( $measures['weight_kg'] ) ),
			),
			'id'           => $product_id,
			'name'         => $product->get_name(),
			'sku'          => Andreani_Product_Bultos::get_effective_sku( $product ),
			'woo_sku'      => (string) $product->get_sku( 'edit' ),
			'type'         => $product->get_type(),
			'thumb_url'    => $thumb_url,
			'thumb_url_lg' => $thumb_id ? wp_get_attachment_image_url( $thumb_id, 'thumbnail' ) : '',
			'weight'       => Andreani_Order_Mapper::round_measure( $product->get_weight() ),
			'length'       => Andreani_Order_Mapper::round_measure( $product->get_length() ),
			'width'        => Andreani_Order_Mapper::round_measure( $product->get_width() ),
			'height'       => Andreani_Order_Mapper::round_measure( $product->get_height() ),
			'bultos'       => count( $bultos_adicionales ),
			'main_ref'     => Andreani_Package_Builder::resolve_main_ref( $product ),
			'bultos_data'  => Andreani_Product_Bultos::to_store_units( Andreani_Order_Mapper::get_bultos_adicionales( $product_id ) ),
			'boxes'        => Andreani_Product_Bultos::MODE_MULTIBULTO === $classification['mode'] ? Andreani_Product_Bultos::to_store_units( $bultos_adicionales ) : array(),
			'apilado'      => $apilado,
			'bigger_from'  => Andreani_Product_Bultos::OVERFLOW_SEPARATE === Andreani_Package_Builder::resolve_overflow( $product )
				? Andreani_Package_Builder::bigger_threshold( $product )['from']
				: 0,
			'state'        => $classification['state'],
			'mode'         => $classification['mode'],
			'units_per_box' => Andreani_Package_Builder::resolve_units_per_box( $product ),
			'overflow'     => Andreani_Package_Builder::raw_overflow( $product ),
			'overflow_effective' => Andreani_Package_Builder::resolve_overflow( $product ),
			'reason'       => self::reason_text( $classification ),
			'box'          => 'missing' === $classification['state'] ? null : Andreani_Package_Builder::store_box_advice( $product, 1 ),
			'packages'     => 'missing' === $classification['state'] ? array() : Andreani_Package_Builder::draw_packages_for_product( $product, $thumb_units ),
			'edit_url'     => $edit_url ?: '',
		);
	}

	/**
	 * @param array $classification Resultado de Andreani_Products_Stats::classify().
	 * @return string Motivo por el que no entra en paquetería, o cadena vacía.
	 */
	private static function reason_text( array $classification ) {
		if ( 'bigger' !== $classification['state'] ) {
			return '';
		}

		$thresholds = Andreani_Product_Bultos::get_canonical_thresholds();
		$formats    = array(
			/* translators: 1: peso del producto, 2: máximo de paquetería */
			'weight'    => __( 'Pesa %1$s kg (máx. %2$s)', 'andreani-shipping' ),
			/* translators: 1: lado más largo, 2: máximo de paquetería */
			'max_side'  => __( 'Lado %1$s cm (máx. %2$s)', 'andreani-shipping' ),
			/* translators: 1: suma de lados, 2: máximo de paquetería */
			'sum_sides' => __( 'Suma %1$s cm (máx. %2$s)', 'andreani-shipping' ),
		);

		if ( ! isset( $formats[ $classification['reason'] ] ) ) {
			return '';
		}

		return sprintf(
			$formats[ $classification['reason'] ],
			Andreani_Product_Bultos::format_preview_number( $classification['value'] ),
			Andreani_Product_Bultos::format_preview_number( $thresholds[ $classification['reason'] ] )
		);
	}

	/**
	 * Medidas de un producto que son varias cajas: cantidad, detalle por caja y
	 * peso total de una unidad, en las unidades de la tienda.
	 *
	 * @param array  $item           Ítem de build_item().
	 * @param string $dimension_unit Unidad de medidas de la tienda.
	 * @return array{count:int,title:string,weight:float}|null Null si no son varias cajas.
	 */
	public static function multibox_measures( array $item, $dimension_unit ) {
		if ( empty( $item['boxes'] ) ) {
			return null;
		}

		$sides  = static function ( $length, $width, $height ) use ( $dimension_unit ) {
			return round( (float) $length, 2 ) . ' × ' . round( (float) $width, 2 ) . ' × ' . round( (float) $height, 2 ) . ' ' . $dimension_unit;
		};
		/* translators: %d: número de caja */
		$label  = __( 'Caja %d', 'andreani-shipping' );
		$first  = isset( $item['eff'] ) ? $item['eff'] : $item;
		$parts  = array( sprintf( $label, 1 ) . ' · ' . $sides( $first['length'], $first['width'], $first['height'] ) );
		$weight = (float) $first['weight'];

		foreach ( array_values( $item['boxes'] ) as $position => $box ) {
			$parts[] = sprintf( $label, $position + 2 ) . ' · ' . $sides( $box['depth'], $box['width'], $box['height'] );
			$weight += (float) $box['weight'];
		}

		return array(
			'count'  => count( $parts ),
			'title'  => implode( ' · ', $parts ),
			'weight' => round( $weight, 3 ),
		);
	}

	/**
	 * @param array $item Ítem de build_item().
	 * @return array{label:string,dims:string,store:bool} Caja para una unidad; label vacío si el producto trae la suya o le faltan medidas.
	 */
	public static function pack_cell( array $item ) {
		$advice = isset( $item['box'] ) ? $item['box'] : null;
		$none   = array( 'label' => '', 'dims' => '', 'store' => false, 'assigned' => false, 'deleted' => false );
		$state  = isset( $item['package_state'] ) ? $item['package_state'] : 'none';

		if ( 'ok' === $state && ! empty( $item['package'] ) ) {
			return array(
				'label'    => $item['package']['name'],
				'dims'     => Andreani_Store_Boxes::dims_text( $item['package'] ) . ( Andreani_Store_Boxes::is_set( $item['package'] ) ? '' : ' cm' ),
				'store'    => true,
				'assigned' => true,
				'deleted'  => false,
			);
		}

		if ( 'deleted' === $state ) {
			return array_merge( $none, array( 'label' => __( 'Paquete eliminado', 'andreani-shipping' ), 'deleted' => true ) );
		}

		if ( ! $advice ) {
			return $none;
		}

		if ( $advice['box'] ) {
			return array_merge( $none, array( 'label' => $advice['box']['name'], 'dims' => Andreani_Store_Boxes::dims_text( $advice['box'] ) . ' cm', 'store' => true ) );
		}

		if ( ! $advice['suggested'] ) {
			return $none;
		}

		$sides = $advice['suggested'];

		return array_merge(
			$none,
			array(
				'label' => __( 'Sugerida', 'andreani-shipping' ),
				'dims'  => '~' . $sides['w'] . '×' . $sides['d'] . '×' . $sides['h'] . ' cm',
			)
		);
	}

	/**
	 * @param array $item Ítem de build_item().
	 * @return array{text:string,title:string,label:string,sub:string,capacity:int} La frase larga, lo que muestra la columna "Cajas" (con su renglón de etiquetas) y cuántas unidades entran por caja (0 en varias cajas).
	 */
	public static function how_cell( array $item ) {
		$strings   = Andreani_Product_Bultos::get_ui_strings();
		$etiquetas = Andreani_Product_Bultos::overflow_supported();
		$separate  = Andreani_Product_Bultos::OVERFLOW_SEPARATE === $item['overflow_effective'];
		$each      = ', ' . $strings['grid_each_label'];

		if ( Andreani_Product_Bultos::MODE_MULTIBULTO === $item['mode'] ) {
			$boxes = (int) $item['bultos'] + 1;

			return array(
				'text'     => sprintf( $strings['grid_in_boxes'], $boxes ),
				'title'    => sprintf( $strings['grid_in_boxes'], $boxes ) . $each,
				'label'    => sprintf( $strings['grid_boxes'], $boxes ),
				'sub'      => $etiquetas ? sprintf( $strings['grid_labels'], $boxes ) : '',
				'capacity' => 0,
			);
		}

		if ( Andreani_Product_Bultos::MODE_APILADO === $item['mode'] ) {
			$capacity = (int) $item['apilado']['maxStackableUnits'];
			$text     = sprintf( $strings['grid_stacked'], $capacity );
		} else {
			$capacity = max( 1, isset( $item['units_per_box'] ) ? (int) $item['units_per_box'] : 1 );
			$text     = $capacity > 1 ? sprintf( $strings['grid_up_to'], $capacity ) : $strings['grid_one_per_box'];
		}

		// En un producto que ya es Bigger la preferencia no cambia nada: cada caja ya lleva la suya.
		$sub = '';
		if ( 1 === $capacity && $separate && $etiquetas && ( ! isset( $item['state'] ) || 'bigger' !== $item['state'] ) ) {
			$sub = $strings['grid_label_unit'];
		}

		return array(
			'text'     => $text,
			'title'    => $separate ? $text . $each : $text,
			'label'    => $capacity > 1 ? sprintf( $strings['grid_up_to'], $capacity ) : $strings['grid_one_box'],
			'sub'      => $sub,
			'capacity' => $capacity,
		);
	}

	/**
	 * @param array $item Ítem de build_item().
	 * @return int Desde cuántas unidades el producto pasa a Bigger por su preferencia de etiquetas; 0 si no aplica.
	 */
	public static function bigger_from( array $item ) {
		if ( 'missing' === $item['state'] || 'bigger' === $item['state'] || Andreani_Product_Bultos::MODE_MULTIBULTO === $item['mode'] ) {
			return 0;
		}

		return Andreani_Product_Bultos::OVERFLOW_SEPARATE === $item['overflow_effective'] ? (int) $item['bigger_from'] : 0;
	}

	/**
	 * @param string $value Valor de la opción del filtro.
	 * @return string SVG de la opción.
	 */
	public static function filter_icon( $value ) {
		$paths = array(
			Andreani_Product_Bultos::MODE_SINGLE       => '<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><path d="M3.3 7 12 12l8.7-5"/><path d="M12 22V12"/>',
			Andreani_Product_Bultos::MODE_APILADO      => '<path d="m12 2 9 5-9 5-9-5z"/><path d="m3 12 9 5 9-5"/><path d="m3 17 9 5 9-5"/>',
			Andreani_Product_Bultos::MODE_MULTIBULTO   => '<rect x="8" y="3" width="8" height="8" rx="1"/><rect x="3" y="13" width="8" height="8" rx="1"/><rect x="13" y="13" width="8" height="8" rx="1"/>',
			Andreani_Product_Bultos::OVERFLOW_SEPARATE => '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L2 12V2h10l8.6 8.6a2 2 0 0 1 0 2.8z"/><path d="M7 7h.01"/>',
			'unassigned'                               => '<rect x="4" y="4" width="16" height="16" rx="2" stroke-dasharray="4 3"/><path d="M12 9v6M9 12h6"/>',
			Andreani_Products_Stats::CLASS_MISSING     => '<path d="m3 16 13-13 5 5L8 21z"/><path d="m7 12 2 2M10 9l2 2M13 6l2 2"/>',
		);

		return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' . $paths[ $value ] . '</svg>';
	}

	/**
	 * @return string[] Ids de los paquetes guardados y 'unassigned'.
	 */
	public static function package_values() {
		return array_merge( wp_list_pluck( Andreani_Store_Boxes::all(), 'id' ), array( 'unassigned' ) );
	}

	/**
	 * @param array $box Paquete guardado, en cm.
	 * @return string SVG que dibuja AndreaniBoxPreview.mountThumbs().
	 */
	public static function package_thumb( array $box ) {
		$packages = array();
		foreach ( Andreani_Store_Boxes::is_set( $box ) ? $box['boxes'] : array( $box ) as $piece ) {
			$packages[] = array( 'w' => $piece['length'], 'd' => $piece['width'], 'h' => $piece['height'], 'kg' => 1, 'units' => 1, 'base' => $piece['height'], 'inc' => 0 );
		}

		return '<svg viewBox="0 0 48 48" aria-hidden="true" data-andr-thumb="' . esc_attr( wp_json_encode( $packages ) ) . '"></svg>';
	}
}
