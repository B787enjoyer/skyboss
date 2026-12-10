class_name GamePanel
extends ScrollContainer
## Bazowa klasa paneli bocznych (Flota, Trasy, Załoga...).
## Statyczne elementy układasz w scenie panelu, a listy wypełnia funkcja refresh().

## Czy odświeżać panel co sekundę (np. stan samolotów w locie)
@export var live := false
@export var title := "Panel"

var screen: Node   # GameScreen

func refresh() -> void:
	pass

func main() -> Node:
	return get_tree().current_scene

## Kontener na listę (czyszczony przy każdym odświeżeniu)
func list() -> VBoxContainer:
	return %List
