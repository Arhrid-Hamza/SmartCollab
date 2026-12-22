<?php
// root sans mot de passe, comme XAMPP
foreach ($cfg['Servers'] as $i => $server) {
    $cfg['Servers'][$i]['AllowNoPassword'] = true;
}
