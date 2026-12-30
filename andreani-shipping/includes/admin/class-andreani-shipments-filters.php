<?php
/**
 * Filtros de Estado y Servicio de Ver mis envíos, resueltos en la consulta.
 *
 * @package Andreani_Shipping
 */

defined( 'ABSPATH' ) || exit;

class Andreani_Shipments_Filters {

	const PROBLEMS = 'problems';

	// El orden es la precedencia al reconocer el servicio; "estandar" es lo que no coincide con ninguno.
	const SERVICE_NEEDLES = array(
		'llega_hoy' => array( 'llega', 'arrives' ),
		'sucursal'  => array( 'sucursal' ),
		'bigger'    => array( 'bigger' ),
	);

	/** Valores de URLs guardadas => casillas que hoy los representan. El JS recibe esta misma tabla. */
	const STATUS_ALIASES = array(
		'packaged'      => array( 'payment_pending', 'to_ship' ),
		'ready'         => array( 'to_ship' ),
		'pending_entry' => array( 'to_ship' ),
		'error'         => array( self::PROBLEMS ),
		'errors'        => array( self::PROBLEMS ),
		'not_delivered' => array( self::PROBLEMS ),
	);

	/**
	 * @return array<string,array{0:string,1:string}> Valor => ( nombre, ayuda ), en el orden del panel.
	 */
	public static function status_options( $has_payment_step ) {
		$ayudas = array(
			Andreani_Shipment_Status::NOT_PACKAGED    => __( 'Todavía no tiene envío', 'andreani-shipping' ),
			Andreani_Shipment_Status::PAYMENT_PENDING => __( 'Generado, falta pagarle a Andreani', 'andreani-shipping' ),
			Andreani_Shipment_Status::TO_SHIP         => __( 'Falta llevarlo a Andreani', 'andreani-shipping' ),
			Andreani_Shipment_Status::IN_TRANSIT      => '',
			Andreani_Shipment_Status::READY_PICKUP    => __( 'En la sucursal, esperando al comprador', 'andreani-shipping' ),
			Andreani_Shipment_Status::DELIVERED       => '',
		);
		if ( ! $has_payment_step ) {
			unset( $ayudas[ Andreani_Shipment_Status::PAYMENT_PENDING ] );
		}

		$options = array();
		foreach ( $ayudas as $value => $ayuda ) {
			$options[ $value ] = array( Andreani_Shipment_Status::label( $value ), $ayuda );
		}
		$options[ self::PROBLEMS ] = array( __( 'Con problemas', 'andreani-shipping' ), __( 'Con error o no entregado', 'andreani-shipping' ) );

		return $options;
	}

	/**
	 * @return array<string,string> Valor => nombre, en el orden del panel.
	 */
	public static function service_options() {
		return array(
			'estandar'  => __( 'Estándar', 'andreani-shipping' ),
			'sucursal'  => __( 'Sucursal', 'andreani-shipping' ),
			'bigger'    => __( 'Bigger', 'andreani-shipping' ),
			'llega_hoy' => __( 'Llega hoy', 'andreani-shipping' ),
		);
	}

	/**
	 * @param string $mode delivery_mode, con las tildes, espacios y mayúsculas que traiga.
	 * @return string Nombre del servicio.
	 */
	public static function service_label( $mode ) {
		$normalized = strtolower( trim( function_exists( 'remove_accents' ) ? remove_accents( $mode ) : $mode ) );
		$names      = self::service_options();

		foreach ( self::SERVICE_NEEDLES as $service => $needles ) {
			foreach ( $needles as $needle ) {
				if ( false !== strpos( $normalized, $needle ) ) {
					return $names[ $service ];
				}
			}
		}

		return $names['estandar'];
	}

	/**
	 * @return string[] Estados del vocabulario pedidos; lo que no está en la lista blanca se descarta.
	 */
	public static function statuses( $csv ) {
		$statuses = array();
		foreach ( self::tokens( $csv ) as $token ) {
			foreach ( isset( self::STATUS_ALIASES[ $token ] ) ? self::STATUS_ALIASES[ $token ] : array( $token ) as $value ) {
				if ( self::PROBLEMS === $value ) {
					array_push( $statuses, Andreani_Shipment_Status::ERROR, Andreani_Shipment_Status::NOT_DELIVERED );
				} elseif ( in_array( $value, Andreani_Shipment_Status::all(), true ) ) {
					$statuses[] = $value;
				}
			}
		}

		return array_values( array_unique( $statuses ) );
	}

	public static function services( $csv ) {
		return array_values( array_intersect( array_keys( self::service_options() ), self::tokens( $csv ) ) );
	}

	private static function tokens( $csv ) {
		return is_string( $csv ) ? array_filter( array_map( 'trim', explode( ',', $csv ) ) ) : array();
	}

	/**
	 * @param string[] $statuses Estados del vocabulario.
	 * @param array    $t        Tablas de pedidos, ver Andreani_Shipments_List::order_tables().
	 * @param string   $id       Expresión SQL del id del pedido.
	 * @return string Condición con AND inicial, o '' si no hay estados.
	 */
	public static function status_sql( array $statuses, array $t, $id ) {
		if ( empty( $statuses ) ) {
			return '';
		}

		$tracking = Andreani_Shipments_List::META_TRACKING_STATUS;
		$explicit = self::meta( $t, $id, Andreani_Shipments_List::META_SHIPPING_STATUS, "m.meta_value <> ''" );
		$tracked  = self::meta( $t, $id, $tracking, "m.meta_value <> ''" );
		$created  = self::meta( $t, $id, '_order_andreani_created', "m.meta_value NOT IN ('', '0')" );

		$shipped = array();
		foreach ( Andreani_Client_Type::all_shipped_meta_keys() as $key ) {
			$shipped[] = self::meta( $t, $id, $key, "m.meta_value NOT IN ('', '0')" );
		}
		$shipped = '(' . implode( ' OR ', $shipped ) . ')';

		$sin_marcas = "NOT {$explicit} AND NOT {$tracked}";
		$internal   = static function ( $status, $flags = '' ) use ( $t, $id, $explicit, $tracking ) {
			$ramas = array( self::meta( $t, $id, Andreani_Shipments_List::META_SHIPPING_STATUS, "m.meta_value = '{$status}'" ) );
			if ( isset( Andreani_Shipments_List::FILTER_TRACKING_LABELS[ $status ] ) && 'pending_entry' !== $status ) {
				$label   = Andreani_Shipments_List::FILTER_TRACKING_LABELS[ $status ];
				$ramas[] = "(NOT {$explicit} AND " . self::meta( $t, $id, $tracking, "m.meta_value = '{$label}'" ) . ')';
			}
			if ( '' !== $flags ) {
				$ramas[] = "({$flags})";
			}

			return '(' . implode( ' OR ', $ramas ) . ')';
		};

		$not_packaged = $internal( 'not_packaged', "{$sin_marcas} AND NOT {$shipped} AND NOT {$created}" );
		$packaged     = $internal( 'packaged', "{$sin_marcas} AND NOT {$shipped} AND {$created}" );
		$has_error    = '(' . self::meta( $t, $id, '_andreani_last_error', "m.meta_value <> ''" ) . " AND NOT {$created})";
		$paydue       = self::payment_due_sql( $t, $id );

		$conditions = array();
		foreach ( $statuses as $status ) {
			switch ( $status ) {
				case Andreani_Shipment_Status::NOT_PACKAGED:
					$conditions[] = "({$not_packaged} AND NOT {$has_error})";
					break;
				case Andreani_Shipment_Status::ERROR:
					$conditions[] = "(({$not_packaged} AND {$has_error}) OR " . $internal( 'error' ) . ')';
					break;
				case Andreani_Shipment_Status::PAYMENT_PENDING:
					$conditions[] = "({$packaged} AND {$paydue})";
					break;
				case Andreani_Shipment_Status::TO_SHIP:
					$conocidos = "'" . implode( "', '", array_diff_key( Andreani_Shipments_List::FILTER_TRACKING_LABELS, array( 'pending_entry' => '' ) ) ) . "'";
					$entrada   = "NOT {$explicit} AND " . self::meta( $t, $id, $tracking, "m.meta_value <> '' AND m.meta_value NOT IN ({$conocidos})" );

					$conditions[] = "({$packaged} AND NOT {$paydue})";
					$conditions[] = $internal( 'ready', "{$sin_marcas} AND {$shipped}" );
					$conditions[] = $internal( 'pending_entry', $entrada );
					break;
				default:
					$conditions[] = $internal( $status );
			}
		}

		return ' AND (' . implode( ' OR ', $conditions ) . ')';
	}

	private static function payment_due_sql( array $t, $id ) {
		$con_pago = array();
		foreach ( Andreani_Client_Type::all() as $type ) {
			if ( $type->has_payment_step() ) {
				$con_pago[] = "'" . $type->id() . "'";
			}
		}
		if ( empty( $con_pago ) ) {
			return '(1=0)';
		}

		$tipo    = self::meta( $t, $id, '_order_andreani_client_type', 'm.meta_value IN (' . implode( ', ', $con_pago ) . ')' );
		$current = class_exists( 'Andreani_Api_Manager' ) ? Andreani_Client_Type::from_id( Andreani_Api_Manager::get_client_type() ) : null;
		if ( $current && $current->has_payment_step() ) {
			$tipo = "({$tipo} OR NOT " . self::meta( $t, $id, '_order_andreani_client_type', "m.meta_value <> ''" ) . ')';
		}

		return "({$tipo} AND NOT " . self::meta( $t, $id, '_order_andreani_tracking_number', "m.meta_value <> ''" ) . ')';
	}

	/**
	 * Mismo criterio que get_order_shipment_data(): la meta del alta y, si falta,
	 * la tarifa elegida en el pedido.
	 *
	 * @param string[] $services Claves de service_options().
	 * @return string Condición con AND inicial, o '' si no hay servicios.
	 */
	public static function service_sql( array $services, array $t, $id ) {
		if ( empty( $services ) ) {
			return '';
		}

		global $wpdb;

		$items = "SELECT 1 FROM {$wpdb->prefix}woocommerce_order_items oi INNER JOIN {$wpdb->prefix}woocommerce_order_itemmeta oim ON oim.order_item_id = oi.order_item_id AND oim.meta_key = '_andreani_rate_id' WHERE oi.order_id = {$id} AND oi.order_item_type = 'shipping' AND ";

		$effective = static function ( array $needles ) use ( $t, $id, $items ) {
			$like = static function ( $column ) use ( $needles ) {
				$parts = array();
				foreach ( $needles as $needle ) {
					$parts[] = "{$column} LIKE '%{$needle}%'";
				}

				return '(' . implode( ' OR ', $parts ) . ')';
			};

			$has_meta = self::meta( $t, $id, '_order_andreani_delivery_mode', "m.meta_value <> ''" );
			$has_rate = "EXISTS ({$items}oim.meta_value <> '')";

			return '(' . self::meta( $t, $id, '_order_andreani_delivery_mode', $like( 'm.meta_value' ) )
				. " OR (NOT {$has_meta} AND EXISTS ({$items}" . $like( 'oim.meta_value' ) . '))'
				. " OR (NOT {$has_meta} AND NOT {$has_rate} AND " . self::meta( $t, $id, '_chosen_shipping', $like( 'm.meta_value' ) ) . '))';
		};

		$conditions = array();
		foreach ( $services as $service ) {
			$conditions[] = 'estandar' === $service
				? 'NOT ' . $effective( array_merge( ...array_values( self::SERVICE_NEEDLES ) ) )
				: $effective( self::SERVICE_NEEDLES[ $service ] );
		}

		return ' AND (' . implode( ' OR ', $conditions ) . ')';
	}

	// Solo recibe condiciones armadas con constantes de esta clase y de la lista blanca: nada de input.
	private static function meta( array $t, $id, $key, $condition ) {
		return "EXISTS (SELECT 1 FROM {$t['meta']} m WHERE m.{$t['fk_col']} = {$id} AND m.meta_key = '{$key}' AND {$condition})";
	}
}
