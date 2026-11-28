'use client'

import { Square } from 'lucide-react'

import { BaseIconToken, type BaseIconTokenProps } from './icon-token'

type BorderTokenProps = Omit<BaseIconTokenProps, 'icon'> & {
  icon?: BaseIconTokenProps['icon']
}

function BorderToken({ icon: Icon = Square, ...props }: BorderTokenProps) {
  return <BaseIconToken icon={Icon} {...props} />
}

export { BorderToken, type BorderTokenProps }
